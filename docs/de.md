# Électricité de Strasbourg

Die Ökostrom-Festpreisangebote von ÉS (Électricité de Strasbourg) für die Energieüberwachung von Gladys:
Base, Nebenzeit und die Week-end-Optionen, mit oder ohne die Option 100 % regional. Und die EJP-Option des regulierten Tarifs, mit den EJP-Tagen von
ÉS.

## Was die Integration macht

Sie fügt dem Vertragsassistenten von Gladys neun Vertragsvorlagen hinzu und liefert Gladys die
landesweiten französischen Feiertage, die die Week-end-Optionen brauchen, und die EJP-Tage von ÉS, die
die EJP-Option braucht. Gladys berechnet dann die
Kosten Ihres Verbrauchs selbst, aus dem Zähler, den Sie bereits verfolgen (Linky, TIC, Stromzange…).

Die Integration verbindet sich nicht mit Ihrem ÉS-Kundenbereich, und es sind keine Zugangsdaten
einzugeben. Ins Internet geht sie nur für die EJP-Option, und nur, wenn Sie einen EJP-Vertrag haben: sie liest die EJP-Tage auf der öffentlichen Website [ejp.es.fr](https://ejp.es.fr/) und prüft einmal täglich auf [es.fr](https://particuliers.es.fr/documentation), ob ÉS eine neue EJP-Preistabelle veröffentlicht hat.

## Die Verträge

| Vorlage in Gladys                                          | ÉS-Vertrag                                  | kWh-Preise         |
| ---------------------------------------------------------- | ------------------------------------------- | ------------------ |
| ÉS Ökostrom Festpreis 1 Jahr – Base                        | Offre verte à prix fixe 1 an                | Die Ihres Vertrags |
| ÉS Ökostrom Festpreis 1 Jahr – Nebenzeit                   | Offre verte à prix fixe 1 an                | Die Ihres Vertrags |
| ÉS Ökostrom Festpreis 1 Jahr – Wochenende                  | Offre verte, Option Week-end Base           | Die Ihres Vertrags |
| ÉS Ökostrom Festpreis 1 Jahr – Wochenende + Nebenzeit      | Offre verte, Week-end et Heures Creuses     | Die Ihres Vertrags |
| ÉS Ökostrom 100 % regional 1 Jahr – Base                   | Offre électricité verte 100 % régionale     | Die Ihres Vertrags |
| ÉS Ökostrom 100 % regional 1 Jahr – Nebenzeit              | Offre électricité verte 100 % régionale     | Die Ihres Vertrags |
| ÉS Ökostrom 100 % regional 1 Jahr – Wochenende             | 100 % régionale, Option Week-end Base       | Die Ihres Vertrags |
| ÉS Ökostrom 100 % regional 1 Jahr – Wochenende + Nebenzeit | 100 % régionale, Week-end et Heures Creuses | Die Ihres Vertrags |
| ÉS Regulierter Tarif – EJP                                 | Tarif réglementé, option EJP                | Gültige Tabelle    |

Der Name Ihres Vertrags und seine Option stehen auf der Vorderseite Ihrer ÉS-Rechnung unter „option
tarifaire“.

**Sie haben den regulierten Tarif Bleu in Base, Nebenzeit oder Tempo?** Diese Optionen sind nicht in
dieser Integration: wählen Sie im selben Assistenten die Vorlagen „Électricité de Strasbourg“ aus dem
Community-Katalog von Gladys. Es gibt sie für jede Anschlussleistung, mit der Preishistorie. Nur die
EJP-Option ist hier, weil der Katalog die EJP-Tage nicht liefern kann.

Die Angebote für Gewerbekunden sind nicht abgedeckt.

## Einen Vertrag anlegen

1. Öffnen Sie **Integrationen → Energieüberwachung → Verträge** und legen Sie einen Vertrag für Ihren Zähler an.
2. Wählen Sie die „ÉS“-Vorlage, die zu Ihrer Rechnung passt.
3. Prüfen Sie die vorgeschlagenen Werte:
   - **Monatliche Grundgebühr**: vorbelegt für 6 kVA (9 kVA für EJP). Die
     Tabelle nach Anschlussleistung steht unter dem Feld: tragen Sie Ihren Betrag ein.
   - **Nebenzeiten**: die Ihres Zählers, festgelegt von Strasbourg Électricité Réseaux (8 Stunden pro
     Tag, oft 22 bis 6 Uhr). Sie stehen auf Ihrer Rechnung.
   - **kWh-Preise**: diese Angebote haben einen ab Vertragsabschluss ein Jahr
     festen Preis. Die Felder sind mit der aktuellen Tabelle vorbelegt: ersetzen Sie sie durch die Preise
     Ihres Vertrags, wenn sie abweichen.
4. Wählen Sie das Startdatum des Vertrags, sehen Sie sich die Vorschau an und speichern Sie.

Alle Preise sind Bruttopreise.

Bei der jährlichen Verlängerung teilt ÉS Ihnen neue Preise mit: geben Sie dann Ihrem Vertrag ein
Enddatum, den Tag vor der Verlängerung, und legen Sie in Gladys ab diesem Datum einen neuen Vertrag mit
diesen Preisen an. Gladys lehnt zwei Verträge ab, die sich am selben Zähler überschneiden.

## Die Week-end-Optionen und die Feiertage

Mit den Week-end-Optionen gilt der günstigere Preis von Samstag 0 Uhr bis Sonntag Mitternacht und an
landesweiten Feiertagen. Karfreitag und der 26. Dezember, Feiertage nur im Elsass, rechnet ÉS wie
Werktage ab: die Integration ebenso.

Die Integration veröffentlicht diese Feiertage im Kalender `holidays-fr` von Gladys. Liefert bereits
eine andere Integration diesen Kalender, behält sie ihn und die ÉS-Vorlagen lesen ihre Werte. Prüfen
Sie dann, dass sie die Feiertage von Elsass-Mosel nicht mitzählt.

## Die EJP-Option

Mit der EJP-Option des regulierten Tarifs (für Neukunden nicht mehr angeboten) ist die kWh an den 22
EJP-Tagen, die ÉS zwischen dem 1. November und dem 31. März festlegt, von 7 Uhr bis 1 Uhr am Folgetag
teurer: das ist die „mobile Spitzenzeit“ („pointe mobile“). Den Rest der Zeit gelten die normalen
Stunden. ÉS hat einen eigenen EJP-Kalender, nicht den von EDF.

**Die EJP-Tage.** Die Integration liest sie von [ejp.es.fr](https://ejp.es.fr/). Während der Saison gibt
ÉS dort jeden Tag ab 16 Uhr bekannt, ob der Folgetag ein EJP-Tag ist. Die Integration prüft stündlich
während der Saison, ab 16 Uhr alle 10 Minuten, solange der Folgetag nicht bekannt gegeben ist, und im
übrigen Jahr einmal pro Tag.

**Ihre früheren Kosten.** Gladys kann Ihre EJP-Kosten vergangener Saisons neu berechnen. Legen Sie einen
EJP-Vertrag pro Preiszeitraum an, mit:

- seinem Startdatum;
- seinem Enddatum, dem Vortag des nächsten Vertrags (für den laufenden Vertrag leer lassen): Gladys lehnt
  zwei Verträge ab, die sich am selben Zähler überschneiden;
- den Preisen dieses Zeitraums (sie stehen auf Ihren Rechnungen; der regulierte Tarif ändert sich meist
  zum 1. Februar und zum 1. August).

Die Integration veröffentlicht dann die EJP-Tage ab dem Beginn Ihres ältesten EJP-Vertrags, und Gladys
berechnet die Kosten neu. Grenzen: ejp.es.fr reicht bis 2021 zurück, Gladys nimmt keine Tage an, die
älter als 5 Jahre sind, und berechnet nur den Verbrauch neu, den es aufgezeichnet hat.

**Das Signal Ihres Zählers.** ÉS rechnet nach dem Signal ab, das Ihr Zähler empfängt: kommt es nicht an,
zählt der Tag als normal. Erreicht dieses Signal Gladys (zum Beispiel ein Modul wie ein Shelly am
EJP-Kontakt), kann eine Szene den Tag mit der Aktion **„EJP-Tag melden“** der Integration melden:

1. Auslöser: Ihr Modul wechselt auf 1.
2. Aktion: „EJP-Tag melden“, Tag „Heute“, Art „EJP-Tag“.

Der gemeldete Tag hat Vorrang vor ejp.es.fr, in beide Richtungen: melden Sie einen als EJP angekündigten
Tag, dessen Signal nicht angekommen ist, als „Normaler Tag“. „Heute“ ist der laufende EJP-Tag oder der,
der heute um 7 Uhr beginnt (vor 1 Uhr nachts ist es noch der des Vortags). Die Kosten werden neu
berechnet.

In der Konfiguration der Integration ist **„EJP-Tage von ejp.es.fr lesen“** standardmäßig aktiviert.
Deaktiviert melden nur Ihre Szenen die Tage; die bereits bekannten bleiben.

**Die Lastabschaltung vorbereiten.** Der Auslöser **„EJP-Tag angekündigt“** startet eine Szene, sobald
ejp.es.fr einen EJP-Tag ankündigt, meist am Vortag gegen 16 Uhr, einmal pro Tag. Die Szene kann das
Datum, „Es ist morgen“, die Zahl der EJP-Tage der Saison und die verbleibenden Tage lesen. Zu Beginn
(7 Uhr) und am Ende (1 Uhr) der mobilen Spitzenzeit übernimmt der Gladys-Auslöser „Wenn sich der aktuelle
Preis oder Tarif eines Energievertrags ändert“.

**Das Widget.** Fügen Sie das Widget **„EJP-Option ÉS“** einem Dashboard hinzu. Es zeigt:

- den aktuellen Preis Ihres EJP-Vertrags, rot während der mobilen Spitzenzeit;
- die verbleibenden EJP-Tage der Saison und die verbleibenden Normaltage bis zum 31. März;
- den laufenden Zeitraum („Normale Stunden“ oder „Mobile Spitzenzeit bis 1 Uhr“), heute und morgen
  („Noch nicht bekannt“, solange ÉS ihn nicht veröffentlicht hat, meist ab 16 Uhr).

Heute, gestern und morgen werden aus dem Kalender `es-ejp-days` von Gladys gelesen: das Widget zeigt die
Tage, die Gladys abrechnet. Die Zähler der Saison kommen von ÉS, für die ganze Saison. Sind die 22
EJP-Tage vorbei, meldet das Widget es: „Keine Sorgen mehr: die 22 EJP-Tage der Saison sind vorbei!“.
Außerhalb der Saison (April bis Oktober) zeigt es nur den Preis und den Zeitraum.

Haben Sie ejp.es.fr deaktiviert, kennt das Widget nur die von Ihren Szenen gemeldeten Tage: während der Saison bleibt ein nicht gemeldeter Tag „Noch nicht bekannt“, obwohl er zu normalen Stunden abgerechnet wird. Damit er als „Normaler Tag“ erscheint, kann eine Szene ihn mit der Art „Normaler Tag“ melden.

**Die Preise und die neuen Tabellen.** Sie sind mit der gültigen ÉS-Tabelle vorbelegt. Der regulierte
Tarif ändert sich meist zum 1. Februar und zum 1. August. Einmal täglich prüft die Integration, ob ÉS auf
der Seite Documentation ihrer Website eine neue Tabelle veröffentlicht hat, ohne die Datei
herunterzuladen, solange sie sich nicht geändert hat. Wenn ja:

- zeigt das Widget „Neue Tabelle vom …“ mit der Schaltfläche **„Tabelle ansehen“**;
- startet der Auslöser **„Neue ÉS-Preistabelle“** eine Szene, einmal pro Tabelle: um Ihnen zum Beispiel
  eine Benachrichtigung zu schicken. Die Szene kann das Veröffentlichungsdatum und die Adresse der
  Tabelle lesen.

Geben Sie dann Ihrem EJP-Vertrag ein Enddatum, den Tag vor der Änderung, und legen Sie ab dem Datum der
Änderung einen neuen EJP-Vertrag mit den neuen Preisen an. Der Hinweis im Widget verschwindet von selbst,
sobald ein neuer EJP-Vertrag erscheint oder sich die Preise eines EJP-Vertrags ändern. Die Tabelle
enthält auch die Option Base: ändert sie für Sie nichts, klicken Sie auf **„Erledigt“**. Antwortet die
Website von ÉS nicht, versucht es die Integration am nächsten Tag erneut; der Fehler wird einmal im
Reiter **Protokolle** der Integration vermerkt.

## Quellen der Preise

- Ökostromangebote: ÉS-Tabellen vom 1. November 2026 (INF-1186 und INF-1192).
- EJP-Option: ÉS-Tabelle des regulierten Tarifs, auslaufende Optionen, gültig am 1. August 2026.

Die gültigen Tabellen stehen auf [particuliers.es.fr](https://particuliers.es.fr/electricite-gaz/electricite/choisir-la-bonne-offre-delectricite).

## Rechtliche Hinweise

Offizielle Website von ÉS: [www.es.fr](https://www.es.fr/).

Diese Integration ist ein unabhängiges Community-Projekt. Sie wird von ÉS Énergies Strasbourg,
Électricité de Strasbourg oder der ÉS-Gruppe weder herausgegeben noch geprüft noch unterstützt und
steht in keiner geschäftlichen Verbindung zu ihnen. Sie ist auch kein offizielles Produkt von Gladys
Assistant.

Die Namen „ÉS“, „Électricité de Strasbourg“ und „ÉS Énergies Strasbourg“ sowie das
ÉS-Logo sind Marken und grafische Elemente ihrer jeweiligen Inhaber. Sie werden hier nur verwendet, um
den Anbieter und seine Verträge zu benennen, ohne den Eindruck einer Partnerschaft erwecken zu wollen.
Auf erste Aufforderung ihres Inhabers werden sie entfernt.

Die Preise sind den von ÉS veröffentlichten Tabellen entnommen, nur zur Information und ohne Gewähr
für Richtigkeit oder Aktualität. Maßgeblich sind allein Ihr ÉS-Vertrag und Ihre Rechnungen: die von
Gladys angezeigten Kosten sind Schätzungen.
