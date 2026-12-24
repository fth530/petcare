# Petvia: ilk derleme ve test rehberi

Bu rehber, Petvia'yı ilk kez derleyip deneyecek kişi için. Kod GitHub'da hazır, ayarlar yerinde. Bu dosyada hiçbir şifre ya da gizli anahtar yok, olmamalı da.

- **Uygulama kimliği:** `com.petviacare.app` (iOS ve Android). Uygulamanın adı Petvia.
- **Kod:** bu depo, `petcare-mvp` klasörü.
- **Derleme ayarları:** `petcare-mvp/eas.json`. Supabase adresi ve Google giriş kimlikleri zaten içinde.
- **Bilgisayar:** Windows yeterli, Mac gerekmiyor. iPhone sürümü Expo'nun bulut sunucularında derleniyor.

## Ücretsiz sınırlar ve masraflar

- **Expo (EAS) ücretsiz plan:** ayda 15 Android ve 15 iOS derlemesi. Sıra önceliği düşük, bu yüzden derleme başlamadan bekleyebilir. Her derleme en fazla 45 dakika sürebilir. Daha fazlası için Starter planı ayda 19 dolar.
- **Apple Developer üyeliği:** zaten var (yıllık ücretli).
- **Google Play:** APK'yı telefona kurmak için gerekmiyor. Mağazaya koymak için ileride tek seferlik 25 dolarlık geliştirici hesabı gerekir.

## 0. Bir kerelik hazırlık (Windows)

1. [nodejs.org](https://nodejs.org) adresinden **LTS** sürümünü indirip kur.
2. [git-scm.com](https://git-scm.com) adresinden Git'i kur.
3. [expo.dev](https://expo.dev) adresinde ücretsiz bir Expo hesabı aç. Bu adım hesabın sahibine ait.
4. PowerShell'i aç ve sırayla şunları yaz:
   ```
   git clone https://github.com/fth530/petcare.git
   cd petcare\petcare-mvp
   npm install
   npm install -g eas-cli
   eas login
   eas init
   ```
5. `eas init` bir **proje kimliği** (projectId, uzun bir UUID) ve Expo kullanıcı adını gösterir. Proje `app.config.js` kullandığı için bu değerleri dosyaya kendisi yazamayabilir. Öyleyse `app.json` içinde `"expo"` bölümüne şunu ekle (iki değer de gizli değil):
   ```json
   "owner": "EXPO_KULLANICI_ADIN",
   "extra": { "eas": { "projectId": "EAS_INIT_IN_VERDIGI_KIMLIK" } }
   ```
   Ya da bu iki değeri batu'ya gönder, o koda ekletsin. Sonra kodu güncellemek için `git pull` yaz.

## 1. Android: telefona kurulacak APK

1. PowerShell'de, `petcare-mvp` klasöründe şunu yaz:
   ```
   eas build -p android --profile preview
   ```
2. "Generate a new Android Keystore?" diye sorarsa **Y** (evet) de. İmza anahtarını Expo oluşturur ve kendi tarafında saklar. Bilgisayarına bir şey indirmen gerekmez.
3. Derleme bitince bir bağlantı ve karekod çıkar. Android telefonda bağlantıyı aç, APK'yı indir ve kur. Telefon "bilinmeyen kaynak" için izin isterse tarayıcıya izin ver.
4. İsteğe bağlı: `--profile development` bir geliştirici sürümü yapar. Bu sürüm, bilgisayarda çalışan `npx expo start` ile birlikte çalışır.

### Android'de Google girişi için SHA-1

Android'de Google girişinin çalışması için Google Cloud'da Android türünde üçüncü bir istemci gerekiyor.

1. İlk Android derlemesinden sonra PowerShell'de `eas credentials -p android` yaz. Ardından **preview** ya da **production** profilini ve **Keystore** bölümünü seç. **SHA1 Fingerprint** satırını kopyala. Aynı değer expo.dev'de proje → **Credentials** → **Android** sayfasında da görünür.
2. Google Cloud Console'da Petvia projesini aç: **Google Auth Platform** → **Clients** → **Create client** → tür **Android**.
   - **Package name:** `com.petviacare.app`
   - **SHA-1:** kopyaladığın değer
3. Bu Android kimliğini Supabase'e eklemen gerekmez. Uygulama, Supabase'e Web istemcisinin kimliğiyle girer.
4. Uygulama ileride Google Play'e çıkınca Play kendi imza anahtarını kullanır. Play Console → **App integrity** sayfasındaki SHA-1 ile bir Android istemcisi daha ekle.

## 2. iOS: Mac ve iPhone olmadan TestFlight

1. PowerShell'de, `petcare-mvp` klasöründe şunu yaz:
   ```
   eas build -p ios --profile production
   ```
2. "Log in to your Apple account?" diye sorar: **Y** de. Apple ID'ni, şifreni ve telefona gelen iki adımlı doğrulama kodunu gir. Bunları yalnızca hesabın sahibi girer; şifre kimseye yazılmaz, bir yere kaydedilmez.
3. EAS dağıtım sertifikasını ve provisioning profilini kendisi oluşturur. Bundle ID `com.petviacare.app`, ve Sign in with Apple izni zaten açık.
4. Derleme bitince TestFlight'a göndermek için şunu yaz:
   ```
   eas submit -p ios --latest
   ```
   App Store Connect'teki Petvia uygulamasını seç. Apple ID ile giriş ister ya da bir App Store Connect API anahtarı önerir. API anahtarı, bir sonraki gönderimi kolaylaştırır.
5. App Store Connect, şifreleme (export compliance) sorusunu sorar. Uygulama yalnızca standart HTTPS kullanıyor. Cevap uygulamanın sahibine ait.
6. **Arkadaşı test eden olarak eklemek:** App Store Connect → Petvia → **TestFlight**.
   - **Internal Testing:** kişi App Store Connect ekibine eklenir (Users and Access). En fazla 100 kişi olabilir ve Apple incelemesi gerekmez.
   - **External Testing:** bir grup açılır, e-posta ya da herkese açık bağlantıyla davet edilir. İlk derleme kısa bir Beta App Review incelemesinden geçer.
   - Test eden kişi iPhone'una **TestFlight** uygulamasını kurar ve gelen davetle Petvia'yı yükler.

## 3. Satın almayı denemek

- **Ürünler:** `petvia_pro_monthly` (aylık) ve `petvia_pro_yearly` (yıllık). RevenueCat'te ikisi de **pro** yetkisine bağlanır ve varsayılan offering'e Monthly ve Annual paketleri olarak eklenir. Uygulama ürün kimliklerini koddan değil, offering'den okur.
- **RevenueCat iOS anahtarı (appl_ ile başlar):** herkese açık bir anahtar ve `eas.json` içinde her profile `EXPO_PUBLIC_REVENUECAT_IOS_KEY` olarak eklendi. Android anahtarı (goog_ ile başlar) henüz yok; Android sürümünde Pro ekranı "satın alma kurulu değil" yazar ve satış yapmaz.
- **Satın alma için kalanlar (hesabın sahibinde):** App Store Connect'te Paid Apps sözleşmesi, banka ve vergi bilgileri; RevenueCat'e App Store bağlantısı için In-App Purchase anahtarı (.p8); Supabase'e `REVENUECAT_SECRET_KEY`. Paid Apps sözleşmesi olmadan deneme satın almaları da çalışmayabilir.
- **TestFlight ile deneme:** TestFlight'tan yapılan satın almalar Apple'ın deneme ortamında yapılır, para çekilmez. App Store'daki ürünler henüz onaylanmamış olsa bile "Ready to Submit" durumundaysa denenebilir. Bu yöntem en gerçekçi deneme.
- **RevenueCat Test Store:** mağaza olmadan satın almayı taklit eder. Anahtarı `test_` ile başlar ve yalnızca geliştirici sürümünde çalışır. Normal (release) sürümde SDK bilerek çöker.
  - Petvia, `test_` anahtarını yalnızca geliştirici sürümünde kullanır, diğer sürümlerde yok sayar.
  - Kullanacaksan anahtarı yalnızca `eas.json` içindeki **development** profiline koy. **preview** ve **production** profillerine asla koyma.
  - TestFlight ve Google Play test kanalları release sayıldığı için Test Store orada çalışmaz.
  - Değeri: Android'de mağaza hesabı olmadan Pro ekranının akışını görmek. Gerçek mağaza denemesinin yerini tutmaz.
- **Sunucu tarafı:** Supabase, kimin Pro olduğunu RevenueCat'in gizli anahtarıyla sorar. Bu anahtar (sk_ ile başlar) yalnızca Supabase panelinde **Edge Functions → Secrets** altına `REVENUECAT_SECRET_KEY` adıyla girilir. Sohbete ya da koda yazılmaz.

## Gerçek cihazda bakılacaklar

- Apple ile ve Google ile giriş: hesap ekranında e-posta görünmeli.
- "Şimdi yedekle" düğmesi, ve ikinci bir telefonda aynı hesapla girince kayıtların geri gelmesi.
- Pro satın alma, geri yükleme, ve AI sınırları (ücretsizde ayda 3 soru).
- Hesabı silme ve çıkış yapma.
