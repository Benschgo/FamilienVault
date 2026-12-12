// Erinnerungs-Dienst: läuft alle 5 Minuten als GitHub Action (siehe .github/workflows/erinnerungen.yml).
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { processGroup } from './plan.mjs';

function appUrlFromEnv() {
  if (process.env.APP_URL) return process.env.APP_URL;
  const repo = process.env.GITHUB_REPOSITORY || 'Benschgo/FamilienVault';
  const [owner, name] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

async function main() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) {
    console.log('::warning::Kein Secret FIREBASE_SERVICE_ACCOUNT hinterlegt – Erinnerungen sind noch aus (siehe Anleitung, Schritt 6).');
    return;
  }
  let serviceAccount;
  try {
    serviceAccount = JSON.parse(raw);
  } catch {
    console.log('::error::FIREBASE_SERVICE_ACCOUNT ist kein gültiger JSON-Inhalt. Bitte den kompletten Inhalt der .json-Datei als Secret einfügen.');
    return;
  }

  initializeApp({ credential: cert(serviceAccount) });
  const db = getFirestore();
  const messaging = getMessaging();
  const appUrl = appUrlFromEnv();
  const nowMs = Date.now();

  const groups = await db.collection('groups').get();
  for (const g of groups.docs) {
    const data = g.data();
    if (data.closed || data.movedAway) continue; // umgezogene Familie: alter Code ist gesperrt
    let status;
    try {
      const r = await processGroup({ groupRef: g.ref, groupData: data, messaging, nowMs, appUrl });
      console.log(`Familie ${g.id.slice(0, 4)}…: ${r.due} fällig, ${r.sent} gesendet, ${r.failed} fehlgeschlagen`);
      status = { lastRun: nowMs, ok: true, error: null };
    } catch (e) {
      console.log(`::error::Familie ${g.id.slice(0, 4)}…: ${e.message}`);
      status = { lastRun: nowMs, ok: false, error: String(e.message).slice(0, 300) };
    }
    await g.ref.update({ scheduler: status }).catch((e) => console.log(`Status nicht gespeichert: ${e.message}`));
  }
  console.log(`Fertig: ${groups.size} Familie(n) geprüft.`);
}

main().catch((e) => {
  // Absichtlich kein Fehler-Exit: sonst schickt GitHub alle 5 Minuten eine Fehler-Mail.
  // Der Status ist in der App unter Einstellungen → Erinnerungs-Dienst zu sehen.
  console.log(`::error::${e.stack || e.message}`);
});
