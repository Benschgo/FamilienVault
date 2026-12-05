// Verbindung zu Firebase. Diese Werte sind NICHT geheim – sie stehen in jeder Web-App
// im Klartext. Geheim ist nur der Dienstkonto-Schlüssel, und der gehört NICHT hierher,
// sondern in die GitHub-Secrets (siehe Anleitung, Schritt 6).
//
// Solange "firebase" null ist, läuft die App im Demo-Modus nur auf dem jeweiligen Gerät.
self.FK_CONFIG = {
  firebase: null,
  vapidKey: '',
};
