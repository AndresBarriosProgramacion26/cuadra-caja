"""Local end-to-end test of reconciliation and export; no network service."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(
    ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT))
)
worker = Thread(target=server.serve_forever, daemon=True)
worker.start()
try:
    with sync_playwright() as playwright:
        import os
        options = {"executable_path": os.environ["CHROMIUM_PATH"]} if "CHROMIUM_PATH" in os.environ else {}
        browser = playwright.chromium.launch(**options)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"http://127.0.0.1:{server.server_address[1]}")
        page.get_by_role("button", name="Probar con datos ficticios").click()
        expect(page.locator("#status")).to_contain_text("4 grupos revisados")
        page.get_by_label("Filtrar estado").select_option("conciliado")
        expect(page.locator("#filas tr")).to_have_count(1)
        button = page.get_by_role("button", name="Descargar diferencias (CSV)")
        button.focus()
        with page.expect_download() as result:
            button.press("Enter")
        download = result.value
        assert download.suggested_filename == "cuadra-caja-diferencias.csv"
        with download.path().open(encoding="utf-8-sig", newline="") as handle:
            rows = list(csv.DictReader(handle))
        assert {r["referencia"] for r in rows} == {"V-002", "V-003", "T-099"}
        ambiguous = next(r for r in rows if r["estado"] == "ambiguo")
        assert ambiguous["registros_caja"] == "3|4"
        expect(button).to_be_focused()
        for width in (390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            expect(page.locator("#manual-vincular")).to_be_disabled()
            page.locator("#manual-caja").select_option("3")
            expect(page.locator("#manual-vincular")).to_be_disabled()
            page.locator("#manual-banco").select_option("2")
            page.locator("#manual-vincular").press("Enter")
            expect(page.locator("#revision-manual")).to_be_focused()
            expect(page.locator("#manual-auditoria li")).to_have_count(1)
            with page.expect_download() as paired:
                button.press("Enter")
            with paired.value.path().open(encoding="utf-8-sig", newline="") as handle:
                remaining = next(r for r in csv.DictReader(handle) if r["referencia"]=="V-003")
            assert (remaining["estado"],remaining["registros_caja"],remaining["registros_banco"])==("pendiente","4","")
            page.get_by_role("button",name="Deshacer vínculo Caja 3 con Banco 2").press("Enter")
            expect(page.locator("#manual-grupo")).to_be_focused()
            expect(page.locator("#manual-auditoria li")).to_have_count(0)
            assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        page.locator("#manual-caja").select_option("3")
        page.locator("#manual-banco").select_option("2")
        page.locator("#manual-vincular").press("Enter")
        expect(page.locator("#manual-auditoria li")).to_have_count(1)
        for target in ("#caja", "#banco"):
            page.locator(target).set_input_files({
                "name": "prueba.csv", "mimeType": "text/csv",
                "buffer": b"fecha,referencia,monto_cop\n2026-12-15,A,5000\n",
            })
        page.get_by_role("button", name="Conciliar archivos").click()
        expect(button).to_be_disabled()
        expect(page.locator("#manual-auditoria li")).to_have_count(0)
        expect(page.locator("#export-help")).to_contain_text("No hay diferencias")
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        assert not errors, errors
        browser.close()
    print("Chromium 390/1280 px: teclado y foco, filtro, vínculo reversible, CSV residual y reinicio.")
finally:
    server.shutdown()
    server.server_close()
    worker.join(timeout=5)
