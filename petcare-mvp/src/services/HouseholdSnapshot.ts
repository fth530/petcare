import { usePetStore } from '../store/petStore';
import { useHouseholdStore } from '../store/householdStore';
import { CloudHouseholdSnapshot } from './CloudSyncService';
import { syncHousehold, SyncResult } from './HouseholdSync';

/** This device's household data, in the shape that is saved to the cloud. */
export function buildLocalSnapshot(): CloudHouseholdSnapshot {
  const pet = usePetStore.getState();
  const household = useHouseholdStore.getState();
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    householdName: household.householdName,
    pets: pet.pets,
    insurancePolicies: pet.insurancePolicies,
    savedVetClinics: pet.savedVetClinics,
    supplies: pet.supplies ?? [],
    members: household.members,
    activityFeed: household.activityFeed,
  };
}

/** Puts a merged snapshot into the stores. */
export function applyMergedSnapshot(m: CloudHouseholdSnapshot): void {
  usePetStore.setState({
    pets: m.pets ?? [],
    insurancePolicies: m.insurancePolicies ?? [],
    savedVetClinics: m.savedVetClinics ?? [],
    // Older app versions don't send supplies; keep ours rather than wiping them.
    ...(Array.isArray(m.supplies) ? { supplies: m.supplies } : {}),
  });
  useHouseholdStore.getState().applyRemoteHousehold({
    householdName: m.householdName, members: m.members, activityFeed: m.activityFeed,
  });
}

/** Pulls, merges with this device's data and (when `push`) saves; then applies the result here. */
export async function runHouseholdSync(push: boolean): Promise<SyncResult> {
  const code = useHouseholdStore.getState().householdCode;
  if (!code) throw new Error('NO_HOUSEHOLD');
  const result = await syncHousehold(code, buildLocalSnapshot(), { push });
  if (result.remoteFound) applyMergedSnapshot(result.merged);
  useHouseholdStore.getState().setLastSyncedAt(result.merged.updatedAt);
  return result;
}
