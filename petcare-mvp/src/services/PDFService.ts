import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { parseISO } from 'date-fns';
import { Medication, Pet } from '../types/PetCare';
import { foodTargetFor } from '../utils/foodTarget';
import { formatLocalizedDate } from '../utils/dateUtils';
import type { Language, TranslationKey } from '../i18n/translations';
import { fill, translate } from '../i18n/translate';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Texts for one PDF in the app's language, HTML-escaped. */
function texts(language: Language) {
  const t = (k: TranslationKey, vars?: Record<string, string | number>) => escapeHtml(vars ? fill(translate(language, k), vars) : translate(language, k));
  const date = (iso: string) => {
    try { return escapeHtml(formatLocalizedDate(parseISO(iso), 'dd MMM yyyy', language)); } catch { return escapeHtml(iso); }
  };
  const now = () => escapeHtml(formatLocalizedDate(new Date(), 'dd MMM yyyy', language));
  const freq = (m: Medication) => {
    switch (m.frequency) {
      case 'daily': return t('freqDaily');
      case 'weekly': return t('freqWeekly');
      case 'monthly': return t('freqMonthly');
      case 'as_needed': return t('freqAsNeeded');
      default: return m.customIntervalDays ? t('everyNDays', { n: m.customIntervalDays }) : t('freqCustom');
    }
  };
  const kind = (p: Pet) => t(p.type === 'dog' ? 'dog' : p.type === 'cat' ? 'cat' : 'other');
  const sev = (s: string) => t(s === 'severe' ? 'sevSevere' : s === 'moderate' ? 'sevModerate' : 'sevMild');
  const dir = language === 'ar' ? 'rtl' : 'ltr';
  return { t, date, now, freq, kind, sev, dir };
}

/** Medicines still being given today (no end date, or ending today or later). */
function activeMedications(pet: Pet): Medication[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return (pet.medications ?? []).filter((m) => !m.endDate || new Date(m.endDate).getTime() >= today.getTime());
}

export async function exportPetPassportAsPDF(pet: Pet, language: Language = 'en'): Promise<void> {
  const { t, date, now, freq, kind, dir } = texts(language);
  const vaccines = pet.healthEvents
    .filter((e) => e.type === 'vaccine' && e.status !== 'planned' && e.status !== 'not_needed')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  const activeMeds = activeMedications(pet);

  const vaccineRows = vaccines.length
    ? vaccines.map((v) => `<tr><td>${escapeHtml(v.title)}</td><td>${date(v.date)}</td><td>${v.nextDueDate ? date(v.nextDueDate) : '—'}</td></tr>`).join('')
    : `<tr><td colspan="3" style="color:#888">${t('pdfNoVaccines')}</td></tr>`;

  const medRows = activeMeds.length
    ? activeMeds
        .map((m) => {
          const timesText = m.reminderTimes?.length ? ` (${escapeHtml(m.reminderTimes.join(', '))})` : '';
          return `<tr><td>${escapeHtml(m.name)}</td><td>${escapeHtml(m.dosage)}</td><td>${freq(m)}${timesText}</td></tr>`;
        })
        .join('')
    : `<tr><td colspan="3" style="color:#888">${t('pdfNoActiveMeds')}</td></tr>`;

  const html = `
<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, Arial, sans-serif; margin: 40px; color: #1a1a2e; }
    .header { display: flex; align-items: center; margin-bottom: 32px; border-bottom: 3px solid #6c63ff; padding-bottom: 16px; }
    .pet-avatar { width: 80px; height: 80px; border-radius: 40px; background: #e8e6ff; display: flex; align-items: center; justify-content: center; font-size: 40px; margin-right: 24px; }
    h1 { font-size: 28px; margin: 0; color: #6c63ff; }
    h2 { font-size: 16px; color: #888; margin: 4px 0 0; font-weight: normal; }
    .section { margin-bottom: 28px; }
    .section-title { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #6c63ff; margin-bottom: 12px; border-bottom: 1px solid #e8e6ff; padding-bottom: 6px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .info-item { background: #f8f7ff; padding: 12px; border-radius: 8px; }
    .info-label { font-size: 11px; color: #888; text-transform: uppercase; }
    .info-value { font-size: 15px; font-weight: 600; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f0edff; padding: 10px; text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
    td { padding: 10px; border-bottom: 1px solid #f0edff; font-size: 14px; }
    .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #bbb; border-top: 1px solid #f0edff; padding-top: 16px; }
    .passport-id { font-size: 11px; color: #aaa; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="pet-avatar">🐾</div>
    <div>
      <h1>${escapeHtml(pet.name)}</h1>
      <h2>${escapeHtml(pet.breed)} · ${kind(pet)} · ${pet.gender === 'male' ? '♂' : '♀'}</h2>
      <div class="passport-id">ID: ${escapeHtml(pet.id.toUpperCase())} · ${t('pdfCreated', { date: now() })}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">${t('pdfBasicInfo')}</div>
    <div class="info-grid">
      <div class="info-item"><div class="info-label">${t('birthDateLabel')}</div><div class="info-value">${pet.dateOfBirth ? date(pet.dateOfBirth) : '—'}</div></div>
      <div class="info-item"><div class="info-label">${t('weightLabel')}</div><div class="info-value">${pet.weightKg} kg</div></div>
      <div class="info-item"><div class="info-label">${t('pdfDailyFood')}</div><div class="info-value">${t('pdfGramsDay', { n: foodTargetFor(pet) })}</div></div>
      <div class="info-item"><div class="info-label">${t('pdfDailyWater')}</div><div class="info-value">${t('pdfServingsDay', { n: pet.waterTargetServings })}</div></div>
      <div class="info-item"><div class="info-label">${t('microchipIdLabel')}</div><div class="info-value">${pet.microchipId ? escapeHtml(pet.microchipId) : '—'}</div></div>
      <div class="info-item"><div class="info-label">${t('neuteredLabel')}</div><div class="info-value">${pet.isNeutered ? t('yesLabel') : t('noUnknownLabel')}</div></div>
      <div class="info-item"><div class="info-label">${t('allergiesLabel')}</div><div class="info-value">${pet.allergies ? escapeHtml(pet.allergies) : t('pdfNone')}</div></div>
      <div class="info-item"><div class="info-label">${t('secEmergency')}</div><div class="info-value">${pet.emergencyContact ? escapeHtml(pet.emergencyContact) : '—'}</div></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">${t('vetInfo')}</div>
    <div class="info-grid">
      <div class="info-item"><div class="info-label">${t('vetName')}</div><div class="info-value">${pet.vet.name ? escapeHtml(pet.vet.name) : '—'}</div></div>
      <div class="info-item"><div class="info-label">${t('vetClinic')}</div><div class="info-value">${pet.vet.clinic ? escapeHtml(pet.vet.clinic) : '—'}</div></div>
      <div class="info-item"><div class="info-label">${t('vetPhone')}</div><div class="info-value">${pet.vet.phone ? escapeHtml(pet.vet.phone) : '—'}</div></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">${t('pdfVaccinations')}</div>
    <table>
      <thead><tr><th>${t('vaccine')}</th><th>${t('pdfDate')}</th><th>${t('pdfNextDue')}</th></tr></thead>
      <tbody>${vaccineRows}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">${t('activeMedications')}</div>
    <table>
      <thead><tr><th>${t('medication')}</th><th>${t('pdfDose')}</th><th>${t('frequency')}</th></tr></thead>
      <tbody>${medRows}</tbody>
    </table>
  </div>

  <div class="footer">
    ${t('pdfGeneratedBy', { date: now() })}
  </div>
</body>
</html>
  `;

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${pet.name} · ${translate(language, 'petPassport')}` });
  }
}

export async function exportVetVisitReportAsPDF(pet: Pet, language: Language = 'en'): Promise<void> {
  const { t, date, now, freq, kind, sev, dir } = texts(language);
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentSymptoms = (pet.symptoms ?? [])
    .filter((s) => new Date(s.date).getTime() >= cutoff)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const recentWeights = [...(pet.weightLogs ?? [])]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  const activeMeds = activeMedications(pet);

  const symptomRows = recentSymptoms.length
    ? recentSymptoms
        .map(
          (s) =>
            `<tr><td>${date(s.date)}</td><td>${escapeHtml(s.description)}</td><td>${sev(s.severity)}</td><td>${s.notes ? escapeHtml(s.notes) : '—'}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="4" style="color:#888">${t('pdfNoSymptoms30')}</td></tr>`;

  const weightRows = recentWeights.length
    ? recentWeights
        .map((w) => `<tr><td>${date(w.date)}</td><td>${w.weightKg} kg</td></tr>`)
        .join('')
    : `<tr><td colspan="2" style="color:#888">${t('pdfCurrentWeight', { n: pet.weightKg })}</td></tr>`;

  const medRows = activeMeds.length
    ? activeMeds
        .map((m) => `<tr><td>${escapeHtml(m.name)}</td><td>${escapeHtml(m.dosage)}</td><td>${freq(m)}</td><td>${m.logs.length}</td></tr>`)
        .join('')
    : `<tr><td colspan="4" style="color:#888">${t('pdfNoActiveMeds')}</td></tr>`;

  const html = `
<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, Arial, sans-serif; margin: 36px; color: #1a1a2e; }
    h1 { font-size: 24px; color: #1d4ed8; margin: 0 0 4px; }
    .sub { color: #666; font-size: 13px; margin-bottom: 24px; }
    .section { margin-bottom: 24px; }
    .title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #1d4ed8; border-bottom: 2px solid #dbeafe; padding-bottom: 4px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .box { background: #f8fafc; padding: 10px; border-radius: 6px; }
    .lbl { font-size: 11px; color: #64748b; text-transform: uppercase; }
    .val { font-size: 14px; font-weight: 600; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #eff6ff; padding: 8px; text-align: left; font-size: 11px; text-transform: uppercase; }
    td { padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  </style>
</head>
<body>
  <h1>${t('pdfVetReport', { name: pet.name })}</h1>
  <div class="sub">${escapeHtml(pet.breed)} · ${kind(pet)} · ${pet.weightKg} kg · ${t('pdfCreated', { date: now() })}</div>

  <div class="section">
    <div class="title">${t('pdfMedicalId')}</div>
    <div class="grid">
      <div class="box"><div class="lbl">${t('microchipIdLabel')}</div><div class="val">${pet.microchipId ? escapeHtml(pet.microchipId) : '—'}</div></div>
      <div class="box"><div class="lbl">${t('neuteredLabel')}</div><div class="val">${pet.isNeutered ? t('yesLabel') : t('noUnknownLabel')}</div></div>
      <div class="box"><div class="lbl">${t('allergiesLabel')}</div><div class="val">${pet.allergies ? escapeHtml(pet.allergies) : t('pdfNone')}</div></div>
      <div class="box"><div class="lbl">${t('chronicLabel')}</div><div class="val">${pet.chronicConditions ? escapeHtml(pet.chronicConditions) : t('pdfNone')}</div></div>
    </div>
  </div>

  <div class="section">
    <div class="title">${t('pdfSymptoms30')}</div>
    <table>
      <thead><tr><th>${t('pdfDate')}</th><th>${t('pdfSymptom')}</th><th>${t('pdfSeverity')}</th><th>${t('pdfNotes')}</th></tr></thead>
      <tbody>${symptomRows}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="title">${t('activeMedications')}</div>
    <table>
      <thead><tr><th>${t('medication')}</th><th>${t('pdfDose')}</th><th>${t('frequency')}</th><th>${t('pdfDosesLogged')}</th></tr></thead>
      <tbody>${medRows}</tbody>
    </table>
  </div>

  <div class="section">
    <div class="title">${t('pdfWeightHistory')}</div>
    <table>
      <thead><tr><th>${t('pdfDate')}</th><th>${t('weightLabel')}</th></tr></thead>
      <tbody>${weightRows}</tbody>
    </table>
  </div>
</body>
</html>
  `;

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: translate(language, 'pdfVetReport').replace('{name}', pet.name) });
  }
}

export interface LostPetPosterOptions {
  lastSeenLocation: string;
  lastSeenDate: string;
  contactPhone: string;
  reward?: string;
  distinguishingMarks?: string;
}

export async function exportLostPetPosterAsPDF(
  pet: Pet,
  options: LostPetPosterOptions,
  language: Language = 'en'
): Promise<void> {
  const { t, dir } = texts(language);
  let photoHtml = '<div class="avatar-fallback">🐾</div>';
  if (pet.avatarUri) {
    try {
      if (pet.avatarUri.startsWith('data:image/')) {
        photoHtml = `<img class="pet-photo" src="${pet.avatarUri}" />`;
      } else {
        const base64 = await FileSystem.readAsStringAsync(pet.avatarUri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        photoHtml = `<img class="pet-photo" src="data:image/jpeg;base64,${base64}" />`;
      }
    } catch {
      photoHtml = '<div class="avatar-fallback">🐾</div>';
    }
  }

  const html = `
<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, Arial, sans-serif; margin: 24px; color: #111827; text-align: center; }
    .banner { background: #dc2626; color: #ffffff; padding: 20px; border-radius: 12px; margin-bottom: 20px; }
    .banner h1 { font-size: 44px; letter-spacing: 4px; margin: 0; font-weight: 900; }
    .banner p { font-size: 18px; margin: 6px 0 0; opacity: 0.95; }
    .photo-wrap { margin: 16px auto; }
    .pet-photo { width: 280px; height: 280px; object-fit: cover; border-radius: 16px; border: 5px solid #dc2626; }
    .avatar-fallback { width: 220px; height: 220px; border-radius: 16px; border: 4px solid #dc2626; background: #fee2e2; display: inline-flex; align-items: center; justify-content: center; font-size: 96px; }
    .name { font-size: 36px; font-weight: 800; margin: 12px 0 4px; color: #111827; }
    .meta { font-size: 18px; color: #4b5563; margin-bottom: 18px; }
    .details { text-align: left; background: #f9fafb; border: 2px solid #e5e7eb; border-radius: 12px; padding: 18px; margin: 0 auto 20px; max-width: 560px; }
    .row { margin-bottom: 10px; font-size: 16px; }
    .lbl { font-weight: 700; color: #374151; }
    .reward { background: #fef3c7; border: 2px solid #f59e0b; color: #92400e; font-size: 22px; font-weight: 800; padding: 12px; border-radius: 10px; margin: 0 auto 20px; max-width: 560px; }
    .contact { background: #111827; color: #ffffff; padding: 20px; border-radius: 12px; max-width: 560px; margin: 0 auto; }
    .contact-title { font-size: 14px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.8; }
    .phone { font-size: 32px; font-weight: 900; margin-top: 6px; letter-spacing: 1px; }
  </style>
</head>
<body>
  <div class="banner">
    <h1>${t(pet.type === 'dog' ? 'pdfLostDog' : pet.type === 'cat' ? 'pdfLostCat' : 'pdfLostPet')}</h1>
    <p>${t('pdfHelpHome', { name: pet.name })}</p>
  </div>

  <div class="photo-wrap">${photoHtml}</div>
  <div class="name">${escapeHtml(pet.name)}</div>
  <div class="meta">${escapeHtml(pet.breed)} · ${t(pet.gender === 'male' ? 'male' : 'female')} · ${pet.weightKg} kg</div>

  ${options.reward ? `<div class="reward">${t('pdfReward', { r: options.reward })}</div>` : ''}

  <div class="details">
    <div class="row"><span class="lbl">${t('pdfLastSeenAt')}:</span> ${escapeHtml(options.lastSeenLocation)}</div>
    <div class="row"><span class="lbl">${t('pdfLastSeenOn')}:</span> ${escapeHtml(options.lastSeenDate)}</div>
    ${pet.microchipId ? `<div class="row"><span class="lbl">${t('microchipIdLabel')}:</span> ${escapeHtml(pet.microchipId)}</div>` : ''}
    ${options.distinguishingMarks ? `<div class="row"><span class="lbl">${t('pdfMarks')}:</span> ${escapeHtml(options.distinguishingMarks)}</div>` : ''}
    ${pet.allergies || pet.chronicConditions ? `<div class="row"><span class="lbl">${t('pdfMedicalAlert')}:</span> ${escapeHtml([pet.allergies, pet.chronicConditions].filter(Boolean).join(' · '))}</div>` : ''}
  </div>

  <div class="contact">
    <div class="contact-title">${t('pdfIfFound')}</div>
    <div class="phone">${escapeHtml(options.contactPhone)}</div>
  </div>
</body>
</html>
  `;

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `${translate(language, 'pdfLostPet')} · ${pet.name}`,
    });
  }
}
