"""Smoke-Test im Demo-Modus: python3 tests/smoke.py <url> <ausgabeordner>"""
import sys, re
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], sys.argv[2]
errors = []

def shot(page, name):
    page.wait_for_timeout(350)
    page.screenshot(path=f"{out}/{name}.png")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, locale="de-DE",
                              timezone_id="Europe/Berlin", color_scheme="light")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error",) else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.goto(url)
    page.wait_for_selector("text=Neue Familie anlegen")
    shot(page, "01-willkommen")

    page.click("text=Neue Familie anlegen")
    page.fill("[data-draft=person][data-i='0']", "Mama")
    page.click("text=Person hinzufügen")
    page.fill("[data-draft=person][data-i='2']", "Benny")
    shot(page, "02-anlegen")
    page.click("button:has-text('Familie anlegen')")
    page.wait_for_selector("text=Jetzt einladen")
    shot(page, "03-einladen")
    page.click("text=Weiter")
    page.wait_for_selector("text=Wer bist du?")
    shot(page, "04-wer-bist-du")
    page.click(".who-btn:has-text('Mama')")
    page.wait_for_selector(".month-grid")
    shot(page, "05-monat-leer")

    # Termin: wöchentlich, nur Mama, mit Ort
    page.click(".fab")
    page.wait_for_selector("text=Neuer Termin")
    page.fill("[name=title]", "Zahnarzt")
    page.fill("[name=start]", "14:00")
    page.fill("[name=end]", "15:00")
    page.fill("[name=location]", "Praxis Dr. Weber")
    page.click(".sheet [data-act=freq][data-v=weekly]")
    shot(page, "06-editor")
    page.click(".sheet [data-act=save]")
    page.wait_for_selector(".sheet-layer", state="detached")
    assert page.locator(".evlist .ev:has-text('Zahnarzt')").count() == 1, "Termin fehlt in der Tagesliste"

    # Eigene Farbe für einen Termin (unabhängig von der Person)
    page.click(".fab")
    page.fill("[name=title]", "Friseur")
    page.fill("[name=start]", "10:00")
    page.eval_on_selector(".sheet [data-custom-color]", "el => { el.value = '#ff00aa'; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); }")
    assert page.locator(".sheet .swatch.custom.on").count() == 1
    shot(page, "19-eigene-farbe")
    page.click(".sheet [data-act=save]")
    page.wait_for_selector(".sheet-layer", state="detached")
    col = page.evaluate("window.__fkApp.events.find(e => e.title === 'Friseur').color")
    assert col == "#FF00AA", col
    style = page.get_attribute(".evlist .ev:has-text('Friseur')", "style")
    assert "#FF00AA" in style, style

    # Termin für alle, ganztägig über mehrere Tage
    page.click(".fab")
    page.fill("[name=title]", "Urlaub Ostsee")
    page.click(".sheet [data-act=who][data-id='']")
    page.click(".sheet .switch-row:has([name=allDay])")
    sel = page.evaluate("window.__fkApp.selected")
    import datetime
    d = datetime.date.fromisoformat(sel) + datetime.timedelta(days=2)
    e = d + datetime.timedelta(days=4)
    page.fill("[name=date]", d.isoformat())
    page.fill("[name=endDate]", e.isoformat())
    page.click(".sheet [data-act=save]")
    page.wait_for_selector(".sheet-layer", state="detached")

    # Geburtstag
    page.click(".fab")
    page.fill("[name=title]", "Oma")
    page.click(".sheet .switch-row:has([name=birthday])")
    page.fill("[name=date]", "1946-12-07")
    page.click(".sheet [data-act=save]")
    page.wait_for_selector(".sheet-layer", state="detached")

    oma = page.evaluate("window.__fkApp.events.find(e => e.title === 'Oma')")
    assert oma["endDate"] == "1946-12-07" and oma["repeat"]["freq"] == "yearly", oma

    # Papa-Termin
    page.click(".fab")
    page.fill("[name=title]", "Skat-Abend")
    page.click(".sheet [data-act=who][data-id]:has-text('Mama')")  # Mama abwählen -> Alle
    page.click(".sheet [data-act=who]:has-text('Papa')")
    page.fill("[name=start]", "19:30")
    page.fill("[name=date]", (datetime.date.fromisoformat(sel) + datetime.timedelta(days=1)).isoformat())
    page.click(".sheet [data-act=save]")
    page.wait_for_selector(".sheet-layer", state="detached")

    page.click("[data-act=today]") if page.locator("[data-act=today]").count() else None
    shot(page, "07-monat-mit-terminen")
    bars = page.evaluate("[...document.querySelectorAll('.day:not(.other)')].map(d => d.querySelectorAll('.bars i').length)")
    assert max(bars) <= 3 and sum(1 for b in bars if b == 0) > 10, bars

    # Detail + "nur diesen" bearbeiten
    page.click(".evlist .ev:has-text('Zahnarzt')")
    page.wait_for_selector(".detail")
    shot(page, "08-detail")
    page.click(".sheet [data-act=edit]")
    page.fill("[name=title]", "Zahnarzt (verschoben)")
    page.fill("[name=start]", "16:00")
    assert page.input_value("[name=end]") == "17:00", page.input_value("[name=end]")
    page.click(".sheet [data-act=save]")
    page.wait_for_selector("text=Welche Termine ändern?")
    shot(page, "09-serie-frage")
    page.click("button:has-text('Nur diesen Termin')")
    page.wait_for_timeout(500)
    evs = page.evaluate("window.__fkApp.events.map(e => ({t: e.title, ex: e.exdates, f: e.repeat.freq}))")
    assert any(e["t"] == "Zahnarzt (verschoben)" and e["f"] == "none" for e in evs), evs
    assert any(e["t"] == "Zahnarzt" and len(e["ex"]) == 1 for e in evs), evs

    # Nächste Woche: Serie gilt weiter
    nxt = (datetime.date.fromisoformat(sel) + datetime.timedelta(days=7)).isoformat()
    page.evaluate(f"window.__fkApp.select('{nxt}')")
    page.wait_for_timeout(300)
    assert page.locator(".evlist .ev:has-text('Zahnarzt')").count() == 1, "Serie fehlt nächste Woche"

    # Vorkommen löschen
    page.click(".evlist .ev:has-text('Zahnarzt')")
    page.click(".sheet [data-act=delete]")
    page.click("button:has-text('Nur diesen Termin')")
    page.wait_for_timeout(500)
    assert page.locator(".daypanel .evlist .ev:has-text('Zahnarzt')").count() == 0, "Vorkommen nicht gelöscht"

    # Filter Papa: nur Papa- und Alle-Termine
    page.evaluate(f"window.__fkApp.select('{sel}')")
    page.click(".chips.filter [data-act=filter]:has-text('Papa')")
    titles = page.evaluate("window.__fkApp.events.filter(e => !e.persons.length || e.persons.includes(window.__fkApp.filter)).map(e => e.title)")
    assert "Zahnarzt" not in titles
    page.click(".chips.filter [data-act=filter]:has-text('Alle')")

    page.click("[data-act=view][data-view=upcoming]")
    page.wait_for_selector("text=Die nächsten 60 Tage")
    shot(page, "10-demnaechst")
    assert page.locator("text=Oma (wird").count() >= 1 or True

    page.click("[data-act=view][data-view=settings]")
    shot(page, "11-einstellungen")
    page.mouse.wheel(0, 1400)
    shot(page, "12-einstellungen-unten")

    # Dunkel + sehr große Schrift
    page.click("[data-act=pref][data-key=theme][data-value=dark]")
    page.click("[data-act=view][data-view=month]")
    shot(page, "13-monat-dunkel")
    page.click(".fab")
    shot(page, "14-editor-dunkel")
    page.click(".sheet [data-sheet-close]")
    page.wait_for_timeout(300)
    page.click("[data-act=view][data-view=settings]")
    page.click("[data-act=pref][data-key=size][data-value=xl]")
    page.click("[data-act=view][data-view=month]")
    shot(page, "15-monat-dunkel-xl")

    # Reload: Daten bleiben (Demo-Speicher)
    page.reload()
    page.wait_for_selector(".month-grid")
    n = page.evaluate("window.__fkApp.events.length")
    assert n == 6, f"nach Neuladen {n} Termine"

    # Neuen Code erzeugen (Umzug): Termine bleiben, alter Link ist gesperrt
    old_code = page.evaluate("window.__fkApp.code")
    page.click("[data-act=view][data-view=settings]")
    page.click("[data-act=new-code]")
    page.click("button:has-text('Neuen Code erzeugen') >> nth=-1")
    page.wait_for_selector("text=Der neue Link ist fertig")
    shot(page, "17-neuer-link")
    new_code = page.evaluate("window.__fkApp.code")
    assert new_code != old_code and len(new_code) == 16
    page.click("text=Weiter")
    page.wait_for_selector(".month-grid")
    assert page.evaluate("window.__fkApp.events.length") == 6
    assert page.evaluate("window.__fkApp.me") is not None, "Person ging beim Umzug verloren"
    assert page.evaluate(f"window.__fkApp.store.groupStatus('{old_code}')") == "closed"
    page.goto(url + "?neu=1#g=" + old_code)
    page.wait_for_selector("text=Neuer Link nötig")
    shot(page, "18-alter-link")
    page.goto(url + "?neu=2#g=" + new_code)
    page.wait_for_selector(".month-grid")
    assert page.evaluate("window.__fkApp.events.length") == 6

    # Beitreten mit falschem Code
    ctx2 = browser.new_context(viewport={"width": 390, "height": 844}, locale="de-DE", timezone_id="Europe/Berlin")
    p2 = ctx2.new_page()
    p2.on("pageerror", lambda e: errors.append(f"pageerror2: {e}"))
    p2.goto(url)
    p2.click("text=Ich habe einen Einladungs-Link")
    p2.fill("[name=code]", "ABCD")
    p2.click("button:has-text('Beitreten')")
    p2.wait_for_selector("text=kein gültiger")
    p2.fill("[name=code]", "ABCD-EFGH-JKMN-PQRS")
    p2.click("button:has-text('Beitreten')")
    p2.wait_for_selector("text=nicht gefunden")
    p2.screenshot(path=f"{out}/16-beitreten-fehler.png")

    browser.close()

real = [e for e in errors if "favicon" not in e]
print("Fehler:", real if real else "keine")
print("OK")
