# روح وضي (Rouh Dia)

A free Quran app for Android, built around the Madinah Mushaf page layout.
No accounts, no ads, no payments. Package: `com.almushaf.app`.

تطبيق مصحف مجاني لأندرويد بصفحات مصحف المدينة النبوية، بدون حسابات ولا إعلانات.

**Download the latest APK:** https://github.com/rouh-dia-app/rouh-dia/releases/latest/download/Rouh-Dia.apk
(Android 7 or newer. Open it in Chrome and allow install from this source once.)

## What it is

A thin native Android shell (`MainActivity.java`, a WebView plus a small native bridge for audio,
downloads, text to speech and sharing) around a single page app written in plain HTML, CSS and JavaScript
(`app/src/main/assets/www/index.html`). There is no framework and no server. Reading and search work offline.

## Features

- Mushaf pager with the 604 printed Madinah pages, in the same order as the printed book
- Search, bookmarks, reading log and weekly reading stats
- Recitations: 170+ reciters from the mp3quran.net catalog, streaming or downloaded per surah, speed and equalizer
- Follow-along highlighting for reciters with timing data
- Prayer times (Aladhan API), qibla, Hijri calendar and occasions
- Muslim toolkit (أدوات المسلم): tasbih, 99 names, zakat calculator, daily worship tracker
- Tasmi (memorization by hiding ayahs), Hisn al-Muslim duas and adhkar (132 chapters, offline, favorites),
  nearby mosques (OpenStreetMap), hadith encyclopedia (Nawawi 40, Hisn texts, chapter titles of the nine books),
  and a juz Amma section for children
- Ruqyah recitation bundled for offline use

Limits: the nearby mosques list needs internet and depends on OpenStreetMap volunteers. Tasmi is a self check
and has no voice recognition. Hadith search covers the Nawawi 40, Hisn al-Muslim and book chapter titles, not
the full text of the large books.

## Repository layout

```
app/src/main/java/com/almushaf/app/MainActivity.java   WebView shell and native bridge
app/src/main/assets/www/index.html                      the whole UI and app logic
app/src/main/assets/www/*.js                            data: quran text, page layout, timings, reciters, hadith, duas
app/src/main/res/                                       icons, styles, extra root certificates (raw/extraroots.pem)
scripts/fetch-assets.sh                                 downloads the large fonts and the ruqyah audio
```

The Quran page fonts (about 50 MB) and the ruqyah audio (17 MB) are not stored in git. The launcher icon in this
repo is a plain placeholder, and the home screen picture of the author's family (`sisters.jpg`) is not published.

## Build

Requirements: JDK 17, Android SDK (platform 33, build-tools), Gradle 7.6.

```bash
./scripts/fetch-assets.sh                 # fonts + ruqyah audio
echo "sdk.dir=/path/to/android-sdk" > local.properties
gradle assembleRelease                    # app/build/outputs/apk/release/app-release-unsigned.apk
# align and sign with your own key:
zipalign -f -p 4 app/build/outputs/apk/release/app-release-unsigned.apk aligned.apk
apksigner sign --ks your.keystore --out Rouh-Dia.apk aligned.apk
```

Release APKs published here are signed with the author's private key, which is not part of this repository.
An APK you sign yourself has a different signature and will not update over the published one.

To preview the UI without Android, open `app/src/main/assets/www/index.html` in a desktop or mobile browser
(the native audio bridge is not available there).

## Credits and data licenses

The MIT license in `LICENSE` covers the original code of this project. These third party resources keep their own terms:

- Quran page fonts QCF v1 (King Fahd Glorious Quran Printing Complex glyph fonts), fetched from
  https://github.com/nuqayah/qpc-fonts. Check the publisher's terms before redistributing the fonts.
- Amiri and Amiri Quran fonts by Khaled Hosny, SIL Open Font License 1.1 (https://github.com/aliftype/amiri)
- Reciter catalog and audio streams: https://mp3quran.net (v3 API); individual ayah audio for some reciters from https://everyayah.com
- Ayah timing data for follow-along: https://github.com/its3li/quran-word-timings (CC0)
- Prayer times: https://aladhan.com API (free, no key)
- Duas and adhkar text: Hisn al-Muslim via https://www.hisnmuslim.com API
- Nearby mosques: OpenStreetMap data through Overpass API mirrors, ODbL (c) OpenStreetMap contributors
- Page layout data was checked against https://alquran.cloud (all 6236 ayah start pages match)
- Hadith: Nawawi 40 full text and chapter titles of the nine hadith books are bundled as JS data files
- Ruqyah recitation (Mishary Alafasy) from archive.org item Roquia_23, used for offline listening

If you are a rights holder and want a resource removed or credited differently, open an issue.
