"""Local end-to-end test of reconciliation and export; no network service."""
import csv
import io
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
        page.get_by_text("Resumen general de la conciliación",exact=True).press("Enter")
        summary_button=page.get_by_role("button", name="Descargar resumen (CSV)")
        def load_summary():
            with page.expect_download() as result:
                summary_button.press("Enter")
            report=result.value
            assert report.suggested_filename=="cuadra-caja-resumen.csv"
            assert "V-003" not in report.path().read_text()
            with report.path().open(encoding="utf-8-sig",newline="") as handle:
                return {r["Métrica"]:int(r["Total"]) for r in csv.DictReader(handle)}
        first=load_summary()
        assert first["Coincidencias automáticas"]==1 and first["Vínculos manuales activos"]==0
        assert first["Grupos ambiguos"]==1 and first["Caja por revisar"]==3

        search=page.get_by_role("searchbox",name="Buscar referencia")
        clear=page.get_by_role("button",name="Limpiar búsqueda")
        search.fill("v-003")
        expect(page.locator("#filas tr")).to_have_count(0)
        expect(page.locator("#vacio")).to_contain_text("No hay referencias")
        expect(page.locator("#conteo-visible")).to_have_text("Mostrando 0 de 4 grupos.")
        expect(page.locator("#manual-form")).to_be_visible()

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
        clear.press("Enter")
        expect(search).to_be_focused()
        expect(page.locator("#filas tr")).to_have_count(1)
        page.get_by_label("Filtrar estado").select_option("ambiguo")
        search.fill(" v-003 ")
        expect(page.locator("#filas tr")).to_have_count(1)
        expect(page.locator("#conteo-visible")).to_have_text("Mostrando 1 de 4 grupos.")
        clear.press("Enter")
        page.get_by_label("Filtrar estado").select_option("conciliado")
        for width in (390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            status_filter=page.get_by_label("Filtrar estado")
            status_filter.select_option("pendiente-banco")
            expect(page.locator("#filas tr")).to_have_count(1)
            expect(page.locator("#filas tr")).to_contain_text("T-099")
            status_filter.select_option("pendiente-caja")
            expect(page.locator("#filas tr")).to_have_count(1)
            expect(page.locator("#filas tr")).to_contain_text("V-002")
            expect(page.locator("#manual-vincular")).to_be_disabled()
            page.locator("#manual-caja").select_option("3")
            expect(page.locator("#manual-vincular")).to_be_disabled()
            page.locator("#manual-banco").select_option("2")
            page.locator("#manual-vincular").press("Enter")
            expect(page.locator("#revision-manual")).to_be_focused()
            expect(page.locator("#manual-auditoria li")).to_have_count(1)
            expect(page.locator("#filas tr")).to_have_count(2)
            expect(page.locator("#filas")).to_contain_text("V-003")
            status_filter.select_option("pendiente-banco")
            expect(page.locator("#filas tr")).to_have_count(1)
            expect(page.locator("#filas tr")).to_contain_text("T-099")
            status_filter.select_option("pendiente-caja")
            paired_summary=load_summary()
            assert paired_summary["Vínculos manuales activos"]==1
            assert paired_summary["Grupos ambiguos"]==0 and paired_summary["Caja por revisar"]==2
            with page.expect_download() as paired:
                button.press("Enter")
            with paired.value.path().open(encoding="utf-8-sig", newline="") as handle:
                remaining = next(r for r in csv.DictReader(handle) if r["referencia"]=="V-003")
            assert (remaining["estado"],remaining["registros_caja"],remaining["registros_banco"])==("pendiente","4","")
            page.get_by_role("button",name="Deshacer vínculo Caja 3 con Banco 2").press("Enter")
            expect(page.locator("#manual-grupo")).to_be_focused()
            expect(page.locator("#manual-auditoria li")).to_have_count(0)
            assert load_summary()==first
            assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        page.locator("#manual-caja").select_option("3")
        page.locator("#manual-banco").select_option("2")
        page.locator("#manual-vincular").press("Enter")
        expect(page.locator("#manual-auditoria li")).to_have_count(1)
        search.fill("v-003")
        for target in ("#caja", "#banco"):
            page.locator(target).set_input_files({
                "name": "prueba.csv", "mimeType": "text/csv",
                "buffer": b"fecha,referencia,monto_cop\n2026-12-15,A,5000\n",
            })
        page.get_by_role("button", name="Conciliar archivos").click()
        expect(button).to_be_disabled()
        expect(search).to_have_value("")
        expect(page.locator("#manual-auditoria li")).to_have_count(0)
        expect(page.locator("#export-help")).to_contain_text("No hay diferencias")
        final=load_summary()
        assert final["Vínculos manuales activos"]==0 and final["Caja por revisar"]==0
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        data_by_side = {
            "#caja": b"fecha,referencia,monto_cop\n2026-12-14,OLD,200\n2026-12-15,PAIR,500\n2026-12-16,KEEP,100\n",
            "#banco": b"fecha,referencia,monto_cop\n2026-12-15,PAIR,500\n2026-12-17,NEW,400\n",
        }
        for selector, data in data_by_side.items():
            page.locator(selector).set_input_files({
                "name": "periodo.csv", "mimeType": "text/csv", "buffer": data,
            })
        page.get_by_label("Desde", exact=True).fill("2026-12-15")
        page.get_by_label("Hasta", exact=True).fill("2026-12-16")
        submit = page.get_by_role("button", name="Conciliar archivos")
        submit.press("Enter")
        expect(page.locator("#status")).to_contain_text("2 grupos revisados")
        expect(page.locator("#period-result")).to_contain_text("Fuera del período: 2")
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        with page.expect_download() as within_period:
            button.press("Enter")
        with within_period.value.path().open(encoding="utf-8-sig", newline="") as handle:
            filtered = list(csv.DictReader(handle))
        assert [(r["referencia"], r["registros_caja"]) for r in filtered] == [("KEEP", "3")]
        page.set_viewport_size({"width": 390, "height": 844})
        page.get_by_label("Hasta", exact=True).fill("2026-12-14")
        submit.press("Enter")
        expect(page.get_by_role("alert")).to_contain_text("posterior")
        expect(page.locator("#resultados")).to_be_hidden()
        page.get_by_label("Hasta", exact=True).fill("")
        page.get_by_label("Desde", exact=True).fill("2027-01-01")
        submit.press("Enter")
        expect(page.locator("#vacio")).to_contain_text("No hay movimientos")
        expect(button).to_be_disabled()
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        page.get_by_label("Desde", exact=True).fill("")
        pager=page.get_by_role("navigation",name="Páginas de resultados")
        prev=page.get_by_role("button",name="Página anterior")
        nxt=page.get_by_role("button",name="Página siguiente")
        position=page.locator("#pagina-rango")
        rows=page.locator("#filas tr")
        def put_rows(selector, refs):
            content="fecha,referencia,monto_cop\n"+"".join(
                f"2026-12-15,{ref},{(900000 if ref == 'F-119' else -900000 if ref == 'F-120' else 500)}\n" for ref in refs
            )
            page.locator(selector).set_input_files({
                "name":"paginacion.csv", "mimeType":"text/csv", "buffer":content.encode(),
            })
        for width in (390,1280):
            page.set_viewport_size({"width":width,"height":844})
            put_rows("#caja",[f"F-{i:03d}" for i in range(1,121)]+["PAIR"])
            put_rows("#banco",["PAIR"])
            submit.press("Enter")
            expect(position).to_contain_text("Página 1 de 3")
            expect(prev).to_be_disabled()
            expect(rows).to_have_count(50)
            expect(rows.last).to_contain_text("F-050")
            nxt.press("Enter")
            expect(position).to_contain_text("Grupos 51 a 100")
            expect(rows.first).to_contain_text("F-051")
            nxt.press("Enter")
            expect(rows).to_have_count(21)
            expect(rows.first).to_contain_text("F-101")
            expect(nxt).to_be_disabled()
            expect(prev).to_be_focused()
            order=page.get_by_label("Orden de resultados")
            expect(order).to_have_value("original")
            order.press("End")
            expect(order).to_have_value("monto")
            expect(order).to_be_focused()
            expect(position).to_contain_text("Página 1 de 3")
            expect(rows.nth(0)).to_contain_text("F-119")
            expect(rows.nth(1)).to_contain_text("F-120")
            expect(button).to_be_enabled()
            # Inspect the Blob from the real download handler without asking
            # Chromium to start repeated file downloads from the same page.
            page.evaluate("""() => {
                window.cuadraCapture = null;
                const create = URL.createObjectURL;
                URL.createObjectURL = function (blob) {
                    window.cuadraCapture = blob.text();
                    URL.createObjectURL = create;
                    return create.call(URL, blob);
                };
            }""")
            button.click()
            expect(page.locator("#export-status")).to_contain_text("Se solicitó")
            contents=page.evaluate("() => window.cuadraCapture")
            refs=[row["referencia"] for row in csv.DictReader(io.StringIO(contents.lstrip("\ufeff")))]
            assert refs==[f"F-{i:03d}" for i in range(1,121)]
            search.fill("f-")
            expect(position).to_contain_text("Página 1 de 3")
            expect(search).to_be_focused()
            expect(rows.first).to_contain_text("F-119")
            order.press("Home")
            expect(rows.first).to_contain_text("F-001")
            nxt.press("Enter")
            page.get_by_label("Filtrar estado").select_option("pendiente")
            expect(position).to_contain_text("Página 1 de 3")
            search.fill("F-120")
            expect(pager).to_be_hidden()
            expect(rows).to_have_count(1)
            expect(rows.first).to_contain_text("F-120")
            assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        for width in (390,1280):
            page.set_viewport_size({"width":width,"height":844})
            def csv_payload(records):
                return {"name":"ficticio.csv","mimeType":"text/csv","buffer":(
                    "fecha,referencia,monto_cop\n"+ "\n".join(records) + "\n").encode()}
            page.locator("#caja").set_input_files(csv_payload(
                [f"2026-07-01,Lote-{i:02d},100" for i in range(51)]+["2026-08-01,Lote-reciente,100"]))
            page.locator("#banco").set_input_files(csv_payload(["2026-06-01,Lote-antiguo,-100"]))
            submit.press("Enter")
            order=page.get_by_label("Orden de resultados")
            expect(order).to_have_value("original")
            nxt.press("Enter")
            expect(position).to_contain_text("Página 2 de 2")
            search.fill("Lote")
            nxt.press("Enter")
            order.press("Home")
            order.press("ArrowDown")
            expect(order).to_have_value("fecha-reciente")
            expect(order).to_be_focused()
            expect(position).to_contain_text("Página 1 de 2")
            expect(rows.first).to_contain_text("Lote-reciente")
            expect(rows.nth(1)).to_contain_text("Lote-00")
            order.press("ArrowDown")
            expect(order).to_have_value("fecha-antigua")
            expect(rows.first).to_contain_text("Lote-antiguo")
            expect(rows.nth(1)).to_contain_text("Lote-00")
            page.get_by_label("Filtrar estado").select_option("pendiente-caja")
            expect(rows.first).to_contain_text("Lote-00")
            assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        ambiguous=[f"D-{i:03d}" for i in range(1,52)]
        put_rows("#caja",[ref for ref in ambiguous for _ in range(2)])
        put_rows("#banco",ambiguous)
        submit.press("Enter")
        page.get_by_label("Filtrar estado").select_option("ambiguo")
        nxt.press("Enter")
        expect(position).to_contain_text("Página 2 de 2")
        expect(rows).to_have_count(1)
        page.locator("#manual-grupo").select_option("50")
        page.locator("#manual-caja").select_option("101")
        page.locator("#manual-banco").select_option("51")
        page.locator("#manual-vincular").press("Enter")
        expect(pager).to_be_hidden()
        expect(rows).to_have_count(50)
        page.get_by_role("button",name="Deshacer vínculo Caja 101 con Banco 51").press("Enter")
        expect(position).to_contain_text("Página 1 de 2")

        put_rows("#caja",[f"C-{i:05d}" for i in range(10000)])
        put_rows("#banco",[f"B-{i:05d}" for i in range(10000)])
        submit.press("Enter")
        expect(position).to_contain_text("Página 1 de 400")
        expect(rows).to_have_count(50)
        nxt.press("Enter")
        expect(position).to_contain_text("Página 2 de 400")
        expect(rows).to_have_count(50)
        assert not errors, errors
        for width in (390, 1280):
            audit_page=browser.new_page(viewport={"width":width,"height":844})
            audit_page.on("pageerror",lambda error: errors.append(str(error)))
            audit_page.goto(f"http://127.0.0.1:{server.server_address[1]}")
            demo_button=audit_page.get_by_role("button",name="Probar con datos ficticios")
            demo_button.press("Enter")
            manual_csv=audit_page.get_by_role("button",name="Descargar vínculos manuales (CSV)")
            expect(manual_csv).to_be_disabled()
            audit_page.get_by_label("Filtrar estado").select_option("conciliado")
            audit_page.get_by_role("searchbox",name="Buscar referencia").fill("no existe")
            for target,value in (("#manual-caja","3"),("#manual-banco","2")):
                audit_page.locator(target).select_option(value)
            audit_page.locator("#manual-vincular").press("Enter")
            expect(manual_csv).to_be_enabled()
            with audit_page.expect_download() as active_pair:
                manual_csv.press("Enter")
            audit=active_pair.value
            assert audit.suggested_filename=="cuadra-caja-vinculos-manuales.csv"
            with audit.path().open(encoding="utf-8-sig",newline="") as handle:
                assert list(csv.DictReader(handle))==[{"registro_caja":"3","registro_banco":"2"}]
            expect(manual_csv).to_be_focused()
            expect(audit_page.locator("#manual-export-status")).to_contain_text("1 vínculo activo")
            audit_page.get_by_role("button",name="Deshacer vínculo Caja 3 con Banco 2").press("Enter")
            expect(manual_csv).to_be_disabled()
            expect(audit_page.locator("#manual-export-status")).to_be_empty()
            for target,value in (("#manual-caja","3"),("#manual-banco","2")):
                audit_page.locator(target).select_option(value)
            audit_page.locator("#manual-vincular").press("Enter")
            demo_button.press("Enter")
            expect(manual_csv).to_be_disabled()
            assert audit_page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
            audit_page.close()
        assert not errors,errors
        for width in (390, 1280):
            page.set_viewport_size({"width": width, "height": 844})
            page.get_by_label("Desde").fill("")
            page.get_by_label("Hasta").fill("")
            demo=page.get_by_role("button", name="Probar con datos ficticios")
            demo.press("Enter")
            expect(page.locator("#filas tr")).to_have_count(4)
            download=page.get_by_role("button",name="Descargar diferencias (CSV)")
            with page.expect_download() as original_download:
                download.press("Enter")
            original_bytes=original_download.value.path().read_bytes()
            sign=page.get_by_label("Signo del monto")
            sign.press("End")
            expect(sign).to_be_focused()
            expect(page.locator("#vacio")).to_contain_text("signo del monto")
            sign.press("ArrowUp")
            expect(sign).to_have_value("negativo")
            expect(page.locator("#filas tr")).to_have_count(1)
            expect(page.locator("#filas")).to_contain_text("T-099")
            with page.expect_download() as sign_download:
                download.press("Enter")
            assert sign_download.value.path().read_bytes() == original_bytes
            lo, hi=page.get_by_label("Mínimo (COP)"), page.get_by_label("Máximo (COP)")
            lo.fill("12000")
            hi.fill("12000")
            hi.press("Enter")
            expect(page.locator("#filas tr")).to_have_count(1)
            expect(page.locator("#filas")).to_contain_text("T-099")
            expect(page.locator("#monto-aplicado")).to_contain_text("Rango aplicado")
            hi.fill("10000")
            hi.press("Enter")
            expect(page.locator("#monto-error")).to_contain_text("Se mantiene el rango anterior")
            expect(page.locator("#filas")).to_contain_text("T-099")
            page.get_by_label("Filtrar estado").select_option("pendiente-caja")
            expect(page.locator("#vacio")).to_contain_text("rango de monto")
            sign.press("Home")
            with page.expect_download() as filtered_download:
                download.press("Enter")
            assert filtered_download.value.path().read_bytes() == original_bytes
            page.get_by_role("button",name="Quitar rango").press("Enter")
            expect(lo).to_be_focused()
            expect(page.locator("#filas")).to_contain_text("V-002")
            expect(page.locator("#monto-error")).to_be_hidden()
            lo.fill("100")
            lo.press("Enter")
            sign.select_option("negativo")
            demo.press("Enter")
            expect(lo).to_have_value("")
            expect(sign).to_have_value("todos")
            expect(page.locator("#monto-aplicado")).to_have_text("Sin rango de monto aplicado.")
            expect(page.locator("#filas tr")).to_have_count(4)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        browser.close()
    print("Chromium 390/1280 px: teclado y foco, filtro, vínculo reversible, CSV residual, período inclusivo, alcance vacío, rango inválido, CSV de vínculos activos y paginación con 20.000 grupos.")
finally:
    server.shutdown()
    server.server_close()
    worker.join(timeout=5)
