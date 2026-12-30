# Vet dnevnik

Aplikacija za telefon u kojoj veterinar vodi pacijente, terapiju po satima i sve drugo što želi da prati (temperatura, apetit, stolica, beleške).

- Radi u pregledaču i može da se doda na početni ekran. Posle prvog otvaranja radi i bez interneta.
- Nema naloga ni servera. Podaci ostaju na telefonu na kom su upisani.
- Ne zvoni i ne šalje podsetnike.
- Doze i satnicu unosi korisnik. Aplikacija ih ne proverava.

## Instalacija

Stranica mora da se otvori preko web adrese (npr. GitHub Pages: Settings → Pages → Deploy from a branch → main → / root).

- **Android:** otvorite adresu u Chrome-u, pa ⋮ → Dodaj na početni ekran.
- **iPhone:** otvorite adresu u Safariju, pa dugme za deljenje → Dodaj na početni ekran.

## Ažuriranje iz Google tabele

Vlasnik vodi terapiju u svojoj Google tabeli, a veterinar dodirne „Ažuriraj” i povuče najnovije. Aplikacija tabelu samo čita.

- Listovi: `Dnevnik` (ID, Datum, Sat, Vrsta, Stavka, Ko, Napomena), `Satnica` (Termin, Sat, Šta, Potvrdio doktor), `Pitanja za doktora` (Grupa, Šta, Šta znamo, Šta pitati, Odgovor doktora, Komentar).
- Tabela mora da bude podeljena preko linka.
- Povezivanje: Pacijenti → Poveži sa Google tabelom, ili lični link `#tabela=ID&ime=Ime`. Link tabele ne stavljajte u ovaj javni repozitorijum.

## Rezervna kopija

Podaci → Sačuvaj rezervnu kopiju. Istim putem se kopija vraća na drugom telefonu.

## Prilagođavanje

Nova polja za praćenje dodaju se u samoj aplikaciji, bez koda. Za veće izmene dajte fajlove `index.html` i `app.js` Claude-u i opišite šta treba. Oblik podataka (`vet-dnevnik-v1`) ne menjajte bez prenosa starih upisa.
