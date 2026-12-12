# Σύνδεσμοι SoundCloud για δοκιμή

Πιθανοί αντίστοιχοι σύνδεσμοι SoundCloud για τα κομμάτια του `archive.json` που έχουν ήδη σύνδεσμο και δεν είναι demo. Το site **δεν** διαβάζει αυτό το αρχείο. Ο κατάλογος φορτώνεται μόνο από το `archive.json`.

**Πώς έγινε η αναζήτηση:** Οι σύνδεσμοι βρέθηκαν με αναζήτηση στο web, περιορισμένη στο `soundcloud.com`, τον Δεκέμβριο του 2026. Το περιβάλλον όπου γράφτηκε το αρχείο δεν είχε πρόσβαση στο ίδιο το SoundCloud. **Κανένας σύνδεσμος δεν έχει ανοιχτεί ή ελεγχθεί στο SoundCloud ή μέσω oEmbed.** Οι τίτλοι προέρχονται από τα αποτελέσματα αναζήτησης. Ένας σύνδεσμος μπορεί να έχει αφαιρεθεί, να μην επιτρέπει ενσωμάτωση ή να είναι διαθέσιμος μόνο σε ορισμένες χώρες. Αυτό ακριβώς ελέγχει η δοκιμή.

**Πώς δοκιμάζεις:** Αντικατέστησε προσωρινά το `link` ενός κομματιού στο `archive.json` με τον σύνδεσμο SoundCloud, κάνε commit και άνοιξε το site από το GitHub Pages. Πάτησε Play στο κομμάτι. Αν το κομμάτι δεν είναι διαθέσιμο, ο player εμφανίζει μήνυμα. Ο αρχικός σύνδεσμος υπάρχει στο ιστορικό του repository. Μπορείς επίσης να ελέγξεις έναν σύνδεσμο ανοίγοντας στον browser το `https://soundcloud.com/oembed?format=json&url=` ακολουθούμενο από τον σύνδεσμο: αν επιστρέψει JSON με τίτλο, το κομμάτι υπάρχει και επιτρέπει ενσωμάτωση.

«Επίσημος λογαριασμός» σημαίνει ότι το αποτέλεσμα αναζήτησης εμφανίζει το κομμάτι ως ανέβασμα του καλλιτέχνη (π.χ. «by The Stooges»), με στοιχεία δισκογραφικής (Rhino/Elektra, Epic/Legacy). Αυτό δεν επιβεβαιώθηκε στο ίδιο το SoundCloud.

## The Stooges — Fun House (1970)

Λογαριασμός: `soundcloud.com/thestooges` (φαίνεται επίσημος, Rhino/Elektra). Οι εκδόσεις είναι τα remasters του 2005.

| Κομμάτι στο archive.json | Σύνδεσμος SoundCloud | Τίτλος στο αποτέλεσμα αναζήτησης |
| --- | --- | --- |
| Down on the Street | https://soundcloud.com/thestooges/down-on-the-street | Down on the Street (2005 Remaster) |
| Loose | — | Δεν βρέθηκε μεμονωμένο κομμάτι |
| T.V. Eye | https://soundcloud.com/thestooges/t-v-eye | T.V. Eye (2005 Remaster) |
| Dirt | https://soundcloud.com/thestooges/dirt | Dirt (2005 Remaster) |
| 1970 | https://soundcloud.com/thestooges/1970-remastered | 1970 (2005 Remaster) |
| Fun House | — | Βρέθηκαν μόνο live εκδοχές και αποσπάσματα sessions |
| L.A. Blues | — | Δεν βρέθηκε |

Το set `https://soundcloud.com/thestooges/sets/funhouse-deluxe-edition` πιθανώς περιέχει και τα υπόλοιπα κομμάτια. Τα sets δεν παίζουν μέσα στο site· άνοιξε το set στο SoundCloud και αντέγραψε τον σύνδεσμο του συγκεκριμένου κομματιού.

## Sly & The Family Stone — There's a Riot Goin' On (1971)

Λογαριασμός: `soundcloud.com/sly-the-family-stone` (φαίνεται επίσημος, Epic/Legacy). Set του άλμπουμ: `https://soundcloud.com/sly-the-family-stone/sets/theres-a-riot-goin-on-1`.

| Κομμάτι στο archive.json | Σύνδεσμος SoundCloud | Τίτλος στο αποτέλεσμα αναζήτησης |
| --- | --- | --- |
| Luv N' Haight | https://soundcloud.com/sly-the-family-stone/luv-n-haight-single-version | Luv N' Haight (Single Version), το πρώτο κομμάτι του set του άλμπουμ |
| | https://soundcloud.com/sly-the-family-stone/luv-n-haight-original | Εναλλακτικά: Luv N' Haight (Original) |
| Just Like a Baby | https://soundcloud.com/sly-the-family-stone/just-like-a-baby | Just Like a Baby |
| Poet | https://soundcloud.com/sly-the-family-stone/poet | Poet |
| Family Affair | https://soundcloud.com/sly-the-family-stone/family-affair-single-version | Family Affair (Single Version), μέσα στο set του άλμπουμ |
| Africa Talks To You ('The Asphalt Jungle') | https://soundcloud.com/sly-the-family-stone/africa-talks-to-you-the | Africa Talks to You ("The Asphalt Jungle") |
| There's a Riot Goin' On | — | Δεν βρέθηκε (στο άλμπουμ είναι σιωπηλό κομμάτι 0:00) |
| Brave And Strong | https://soundcloud.com/sly-the-family-stone/brave-strong-single-master | Brave & Strong (Single Version) |
| (You Caught Me) Smilin' | — | Δεν βρέθηκε μεμονωμένο κομμάτι· υπάρχει στο set του άλμπουμ |
| Time | — | Δεν βρέθηκε μεμονωμένο κομμάτι· υπάρχει στο set του άλμπουμ |
| Spaced Cowboy | https://soundcloud.com/sly-the-family-stone/spaced-cowboy | Spaced Cowboy |
| Running Away | https://soundcloud.com/sly-the-family-stone/runnin-away-single-version | Runnin' Away (Single Version) |
| Thank You for Talkin' to Me | https://soundcloud.com/sly-the-family-stone/thank-you-for-talkin-to-me | Thank You for Talkin' to Me, Africa |

## Υπόλοιπα κομμάτια

| Κομμάτι στο archive.json | Σύνδεσμος SoundCloud | Σημείωση |
| --- | --- | --- |
| Sapphire and Steel - TV intro | https://soundcloud.com/transdiffusion/sapphire-and-steel | Ανέβασμα του Transdiffusion (οργανισμός για την ιστορία της τηλεόρασης), όχι του κατόχου των δικαιωμάτων. Δεν είναι βέβαιο ότι περιέχει μόνο το intro |
| Arctic Monkeys — I Bet You Look Good On The Dancefloor | https://soundcloud.com/arcticmonkeys_am/i-bet-you-look-good-on-the-dancefloor-1 | Εμφανίζεται «by Arctic Monkeys». Δεν επιβεβαιώθηκε ότι ο λογαριασμός `arcticmonkeys_am` είναι επίσημος |
| Amy Winehouse — Valerie | https://soundcloud.com/markronson/valerie-version-revisited | Valerie (Version Revisited) [feat. Amy Winehouse], από τον λογαριασμό του Mark Ronson |
| Leyland Kirby — When We Parted, My Heart Wanted To Die | — | Δεν βρέθηκε. Ο λογαριασμός `soundcloud.com/leylandkirby` έχει άλλα κομμάτια από το *Sadly, the Future Is No Longer What It Was*, π.χ. https://soundcloud.com/leylandkirby/leyland-kirby-the-sound-of-music-vanishing |
| Leyland Kirby — The Death Of Rave (Complete Album) | — | Ο τωρινός σύνδεσμος είναι το demo αρχείο `assets/demo-4.wav`. Υπάρχει set: https://soundcloud.com/leylandkirby/sets/leyland-kirby-presents-v-vm (δεν παίζει μέσα στο site). Ο λογαριασμός `thedeathofrave` είναι άλλο, νεότερο project με το ίδιο όνομα |

## Παρατηρήσεις για τους τωρινούς συνδέσμους

Αυτά δεν άλλαξαν στο `archive.json`· σημειώνονται για να τα ελέγξεις:

- **Dirt:** ο σύνδεσμος Spotify δείχνει σε σελίδα καλλιτέχνη (`/artist/…`), όχι σε κομμάτι. Γι' αυτό το Play είναι ανενεργό.
- **Fun House** και **L.A. Blues:** έχουν τον ίδιο σύνδεσμο Spotify (`07qoAjE0wObVAAfyIevTNV`).
- **Africa Talks To You ('The Asphalt Jungle'):** έχει τον ίδιο σύνδεσμο Spotify με το **1970** των Stooges (`0L7F1blNNYj3AjIu4gCjhP`).
