import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type MemberRole = 'owner' | 'family' | 'sitter';

export interface HouseholdMember {
  id: string;
  name: string;
  role: MemberRole;
  joinedAt: string;
}

export interface HouseholdActivity {
  id: string;
  memberName: string;
  action: string;
  petName?: string;
  timestamp: string;
}

interface HouseholdStore {
  householdCode: string | null;
  householdName: string;
  memberName: string;
  memberRole: MemberRole;
  members: HouseholdMember[];
  activityFeed: HouseholdActivity[];
  lastSyncedAt: string | null;

  createHousehold: (householdName: string, memberName: string, inviteCode: string) => void;
  joinHousehold: (inviteCode: string, memberName: string, role: MemberRole) => void;
  leaveHousehold: () => void;
  addActivity: (action: string, petName?: string) => void;
  setLastSyncedAt: (iso: string) => void;
  applyRemoteHousehold: (data: {
    householdName?: string;
    members?: HouseholdMember[];
    activityFeed?: HouseholdActivity[];
  }) => void;
}

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const useHouseholdStore = create<HouseholdStore>()(
  persist(
    (set, get) => ({
      householdCode: null,
      householdName: '',
      memberName: '',
      memberRole: 'owner',
      members: [],
      activityFeed: [],
      lastSyncedAt: null,

      createHousehold: (householdName, memberName, inviteCode) => {
        const now = new Date().toISOString();
        set({
          householdCode: inviteCode,
          householdName: householdName.trim() || 'My Pet Family',
          memberName: memberName.trim(),
          memberRole: 'owner',
          members: [{ id: makeId(), name: memberName.trim(), role: 'owner', joinedAt: now }],
          activityFeed: [
            {
              id: makeId(),
              memberName: memberName.trim(),
              action: 'created the household',
              timestamp: now,
            },
          ],
        });
      },

      joinHousehold: (inviteCode, memberName, role) => {
        const now = new Date().toISOString();
        const code = inviteCode.trim().toUpperCase();
        const name = memberName.trim();
        set((state) => {
          const exists = state.members.some(
            (m) => m.name.toLowerCase() === name.toLowerCase()
          );
          const nextMembers = exists
            ? state.members
            : [...state.members, { id: makeId(), name, role, joinedAt: now }];
          return {
            householdCode: code,
            householdName: state.householdName || `Household ${code}`,
            memberName: name,
            memberRole: role,
            members: nextMembers,
            activityFeed: [
              { id: makeId(), memberName: name, action: `joined as ${role}`, timestamp: now },
              ...state.activityFeed,
            ].slice(0, 50),
          };
        });
      },

      leaveHousehold: () =>
        set({
          householdCode: null,
          householdName: '',
          memberName: '',
          memberRole: 'owner',
          members: [],
          activityFeed: [],
          lastSyncedAt: null,
        }),

      addActivity: (action, petName) => {
        const { memberName } = get();
        const actor = memberName || 'Me';
        set((state) => ({
          activityFeed: [
            {
              id: makeId(),
              memberName: actor,
              action,
              petName,
              timestamp: new Date().toISOString(),
            },
            ...state.activityFeed,
          ].slice(0, 50),
        }));
      },

      setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),

      applyRemoteHousehold: (data) =>
        set((state) => ({
          householdName: data.householdName || state.householdName,
          members: Array.isArray(data.members) && data.members.length > 0 ? data.members : state.members,
          activityFeed: Array.isArray(data.activityFeed) ? data.activityFeed.slice(0, 50) : state.activityFeed,
        })),
    }),
    {
      name: 'petcare-household',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
