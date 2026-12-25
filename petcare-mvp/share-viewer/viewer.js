// Shows a Petvia share card. Everything from the server is inserted as text, never as HTML.
(function () {
  var tr = (navigator.language || '').toLowerCase().indexOf('tr') === 0;
  var L = tr ? {
    loading: 'Yükleniyor…', gone: 'Bu kart artık açık değil. Süresi dolmuş ya da sahibi erişimi kapatmış olabilir.',
    setup: 'Bu sayfa henüz ayarlanmamış.', error: 'Kart yüklenemedi. Bağlantını kontrol edip sayfayı yenile.',
    until: 'Salt okunur kart\nGeçerlilik: ', basics: 'Temel bilgiler', vaccines: 'Aşılar', meds: 'İlaçlar', health: 'Sağlık notları',
    vet: 'Veteriner', emergency: 'Acil durum', breed: 'Irk', age: 'Yaş', weight: 'Kilo', sex: 'Cinsiyet', chip: 'Çip', neutered: 'Kısır',
    yes: 'Evet', no: 'Hayır', years: 'yıl', months: 'ay', male: 'Erkek', female: 'Dişi', last: 'Son', next: 'Sonraki', allergies: 'Alerjiler', conditions: 'Hastalıklar',
    freq: { daily: 'Her gün', weekly: 'Haftalık', monthly: 'Aylık', as_needed: 'Gerektiğinde', custom: 'Özel' },
    footer: 'Bu bilgileri hayvanın sahibi Petvia ile paylaştı. Tıbbi kararlar için veterinerin kendi kayıtlarını esas alın.',
  } : {
    loading: 'Loading…', gone: 'This card is no longer open. It may have expired, or the owner closed it.',
    setup: 'This page is not set up yet.', error: 'The card could not be loaded. Check your connection and reload.',
    until: 'Read-only card\nValid until ', basics: 'Basics', vaccines: 'Vaccines', meds: 'Medications', health: 'Health notes',
    vet: 'Vet', emergency: 'Emergency contact', breed: 'Breed', age: 'Age', weight: 'Weight', sex: 'Sex', chip: 'Microchip', neutered: 'Neutered',
    yes: 'Yes', no: 'No', years: 'y', months: 'mo', male: 'Male', female: 'Female', last: 'Last', next: 'Next', allergies: 'Allergies', conditions: 'Conditions',
    freq: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', as_needed: 'As needed', custom: 'Custom' },
    footer: 'The owner shared this with Petvia. For medical decisions, go by the vet\u2019s own records.',
  };
  var app = document.getElementById('app');
  var state = document.getElementById('state');
  document.documentElement.lang = tr ? 'tr' : 'en';
  state.textContent = L.loading;

  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = String(text); if (cls) e.className = cls; return e; }
  function fmt(iso) { try { return new Date(iso).toLocaleString(tr ? 'tr-TR' : undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } }
  function day(iso) { try { return new Date(iso).toLocaleDateString(tr ? 'tr-TR' : undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return iso; } }
  function section(title, rows) {
    var s = el('section'); s.appendChild(el('h2', title));
    rows.forEach(function (r) { var row = el('div', null, 'row'); row.appendChild(el('span', r[0])); row.appendChild(el('span', r[1], 'muted')); s.appendChild(row); });
    return s;
  }
  function show(msg) { state.textContent = msg; }

  var cfg = window.PETVIA_SHARE_CONFIG || {};
  var token = (location.hash || '').replace(/^#/, '');
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !/^https:\/\//.test(cfg.supabaseUrl)) return show(L.setup);
  if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) return show(L.gone);

  fetch(cfg.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/get_pet_share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey },
    body: JSON.stringify({ p_token: token }),
    referrerPolicy: 'no-referrer',
  }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (data) {
    if (!data || !data.payload) return show(L.gone);
    var p = data.payload, pet = p.pet || {};
    app.textContent = '';
    // The species is only on the card when the owner shared the basics; without it a paw is shown.
    var kind = pet.species === 'dog' || pet.species === 'cat' ? pet.species : 'other';
    app.className = kind;
    var h = el('header'); h.appendChild(el('h1', pet.name || '')); h.appendChild(el('p', L.until + fmt(data.expiresAt)));
    var art = el('img'); art.src = kind === 'other' ? 'paw.svg' : kind + '.svg'; art.alt = ''; h.appendChild(art);
    app.appendChild(h);
    var basics = [];
    if (pet.breed) basics.push([L.breed, pet.breed]);
    if (typeof pet.ageMonths === 'number') {
      var y = Math.floor(pet.ageMonths / 12), mo = pet.ageMonths % 12;
      basics.push([L.age, (y ? y + ' ' + L.years + ' ' : '') + mo + ' ' + L.months]);
    }
    if (pet.weightKg) basics.push([L.weight, pet.weightKg + ' kg']);
    if (pet.sex) basics.push([L.sex, pet.sex === 'male' ? L.male : L.female]);
    if (typeof pet.neutered === 'boolean') basics.push([L.neutered, pet.neutered ? L.yes : L.no]);
    if (pet.microchipId) basics.push([L.chip, pet.microchipId]);
    if (basics.length) app.appendChild(section(L.basics, basics));
    if (p.vaccines && p.vaccines.length) app.appendChild(section(L.vaccines, p.vaccines.map(function (v) {
      var parts = []; if (v.lastDone) parts.push(L.last + ': ' + day(v.lastDone)); if (v.nextDue) parts.push(L.next + ': ' + day(v.nextDue));
      return [v.name, parts.join('\n')];
    })));
    if (p.medications && p.medications.length) app.appendChild(section(L.meds, p.medications.map(function (m) {
      return [m.name + (m.dosage ? ' · ' + m.dosage : ''), L.freq[m.frequency] || m.frequency];
    })));
    if (p.health) {
      var hs = []; if (p.health.allergies) hs.push([L.allergies, p.health.allergies]); if (p.health.conditions) hs.push([L.conditions, p.health.conditions]);
      if (hs.length) app.appendChild(section(L.health, hs));
    }
    if (p.vet) app.appendChild(section(L.vet, [[p.vet.name || p.vet.clinic || '', [p.vet.clinic, p.vet.phone].filter(Boolean).join('\n')]]));
    if (p.emergencyContact) app.appendChild(section(L.emergency, [[p.emergencyContact, '']]));
    // The first section becomes the shelf the pet leans on.
    var shelf = el('div', null, 'shelf'), first = h.nextSibling;
    if (first) { app.insertBefore(shelf, first); shelf.appendChild(first); } else { shelf.appendChild(el('section')); app.appendChild(shelf); }
    app.appendChild(el('p', L.footer, 'note'));
  }).catch(function () { show(L.error); });
})();
