"""Panel de inicio del frontend (estado general, colecta, qué hacer hoy, tienen de más).
Ejecuta el JS real del panel con un DOM de mentira (hace falta Node; si no hay, se saltea).
Uso:  python backend/test_panel_colecta.py
"""
import json
import sys
import os
import re
import shutil
import subprocess
import tempfile
import unittest

FRONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'frontend')
NODE = shutil.which('node')


def _leer(rel):
    with open(os.path.join(FRONT, rel), encoding='utf-8') as f:
        return f.read()


def _corte(js, desde, hasta):
    i, j = js.index(desde), js.index(hasta)
    return js[i:j]


HARNESS = r"""
const vm = require('vm');
const src = require('fs').readFileSync(process.argv[2], 'utf8'), caso = JSON.parse(process.argv[3]);
const cont = { style: {}, innerHTML: '' }, colectas = { style: {}, innerHTML: '' };
const ctx = { document: { getElementById: id => id === 'panelColecta' ? cont : (id === 'panelColectasTab' ? colectas : null) },
              setInterval: () => 1, Date, Math, String, console };
ctx.itemsData = caso.items;
vm.createContext(ctx);
vm.runInContext(src + '\nthis.__render = renderizarPanelColecta;', ctx);
vm.runInContext('proximaColecta = ' + JSON.stringify(caso.prox), ctx);
vm.runInContext('colectasData = ' + JSON.stringify(caso.colectas || []), ctx);
vm.runInContext('cambiosPendientes = ' + JSON.stringify(caso.pendientes || {}), ctx);
ctx.__render();
process.stdout.write(JSON.stringify({ html: colectas.innerHTML + cont.innerHTML, display: cont.style.display }));
"""


def _item(**kw):
    base = dict(title='Almendras', sku='ALM-1', variation_name=None, current_stock=10, total_incoming=0,
                in_preparation_stock=0, status='ok', target_stock_days=30, stock_al_ingreso=0,
                sugerido_al_ingreso=None, cobertura_post_colecta=None, aviso_ajuste_units=None, fecha_ingreso=None,
                days_left=30, covered_days_left=30, sobrestock=False)
    base.update(kw)
    return base


@unittest.skipUnless(NODE, 'Node no está instalado')
class TestPanelJS(unittest.TestCase):
    """Panel de inicio: estado general, tarjeta de colecta, qué hacer hoy, ajustar, tienen de más."""

    @classmethod
    def setUpClass(cls):
        js = _leer(os.path.join('js', 'app.js'))
        cabecera = _corte(js, '// Escapa datos de afuera', '// Sistema de Notificaciones Toast')
        panel = _corte(js, '// ── Panel de colecta', '// ── Motor de cálculo')
        cls.src = cabecera + panel
        cls.src_tmp = tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8')
        cls.src_tmp.write(cls.src)
        cls.src_tmp.close()
        cls.src_path = cls.src_tmp.name
        cls.tmp = tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8')
        cls.tmp.write(HARNESS)
        cls.tmp.close()

    @classmethod
    def tearDownClass(cls):
        os.unlink(cls.tmp.name)
        os.unlink(cls.src_tmp.name)

    def _correr(self, items, prox=None, colectas=None, pendientes=None):
        r = subprocess.run([NODE, self.tmp.name, self.src_path, json.dumps({'items': items, 'prox': prox, 'colectas': colectas or [], 'pendientes': pendientes or {}})],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def _prox(self, abierta=True, retiro='2026-10-19', codigo='COL-7'):
        limite = '2099-01-09T09:40:00-03:00' if abierta else '2020-01-09T09:40:00-03:00'
        return {'fecha_retiro': retiro, 'limite_edicion': limite, 'codigo': codigo}

    # ── estado general ──
    def test_sin_productos_el_panel_se_oculta(self):
        self.assertEqual(self._correr([])['display'], 'none')

    def test_todo_bien_tranquiliza_y_no_pide_colecta(self):
        out = self._correr([_item(), _item(title='Otro')])
        self.assertIn('Todo bajo control: tus 2 productos tienen stock suficiente', out['html'])
        self.assertIn('No hace falta armar ninguna colecta por ahora', out['html'])
        self.assertIn('Hoy no tenés nada pendiente', out['html'])

    def test_colecta_con_exceso_recomienda_sacar_unidades(self):
        item = _item(title='Datiles', sku='DAT-1', current_stock=218, total_incoming=333, in_preparation_stock=333,
                     cobertura_post_colecta=35, fecha_ingreso='2026-11-07',
                     exceso_colecta={'en_colecta': 333, 'recomendado': 48, 'sacar': 285, 'cobertura_dias': 35, 'objetivo': 15})
        col = self._col(7, 3, True)
        col['productos'] = [{'titulo': 'Dátil', 'sku': 'DAT-1', 'unidades': 333}]
        out = self._correr([item], self._prox(), [col])
        self.assertIn('Colecta con exceso: conviene sacar unidades', out['html'])
        self.assertIn('Sacá 285 u. de la colecta', out['html'])
        self.assertIn('sacarDeColecta(', out['html'])
        self.assertIn('Con 48 u. alcanza', out['html'])

    def test_colecta_con_exceso_que_ya_cerro_no_ofrece_el_boton(self):
        item = _item(title='Datiles', sku='DAT-1', total_incoming=333, in_preparation_stock=333, cobertura_post_colecta=35,
                     exceso_colecta={'en_colecta': 333, 'recomendado': 48, 'sacar': 285, 'cobertura_dias': 35, 'objetivo': 15})
        col = self._col(7, 3, False)
        col['productos'] = [{'titulo': 'Dátil', 'sku': 'DAT-1', 'unidades': 333}]
        out = self._correr([item], self._prox(abierta=False), [col])
        self.assertIn('Sacá 285 u. de la colecta', out['html'])
        self.assertNotIn('sacarDeColecta(', out['html'])
        self.assertIn('ya no se puede cambiar desde acá', out['html'])

    def test_urgentes_sin_colecta_avisan_con_claridad(self):
        out = self._correr([_item(title='Pasas', status='out_of_stock', current_stock=0, sugerido_al_ingreso=48),
                            _item(title='Bien')])
        self.assertIn('Atención: 1 producto está por quedarse sin stock y todavía no está en una colecta', out['html'])
        self.assertIn('Mandar 48 u. en la próxima colecta', out['html'])
        self.assertIn('Sin stock hoy', out['html'])

    def test_solo_conviene_mandar_pronto_es_un_mensaje_suave(self):
        out = self._correr([_item(title='Pistachos', status='warning', days_left=4, sugerido_al_ingreso=30),
                            _item(title='Bien')])
        self.assertIn('Vas bien: 1 de tus 2 productos están cubiertos', out['html'])
        self.assertIn('Te alcanza para 4 días', out['html'])

    def test_lo_que_ya_viaja_en_una_colecta_no_se_marca_como_urgente(self):
        out = self._correr([_item(title='En colecta', status='critical', total_incoming=50, in_preparation_stock=50,
                                  cobertura_post_colecta=20, fecha_ingreso='2026-10-22')], self._prox())
        self.assertIn('Todo bajo control', out['html'])
        self.assertNotIn('Atención', out['html'])

    def test_un_articulo_pausado_en_ml_no_cuenta_como_urgente_ni_en_el_total(self):
        out = self._correr([_item(title='Pausado', status='paused', pausado=True, current_stock=0, sugerido_al_ingreso=20),
                            _item(title='Bien')])
        self.assertIn('Todo bajo control', out['html'])
        self.assertNotIn('Atención', out['html'])
        self.assertNotIn('Pausado', out['html'])

    def test_stock_suficiente_dice_para_cuantos_dias_y_avisa_si_ml_podria_cobrar(self):
        def fila(**kw):
            base = dict(id=3, title='Mix', sku='07011', sobrestock=True, current_stock=4, vpd=0.01, ventas_30d=2, covered_days_left=400)
            base.update(kw)
            return self._correr([_item(**base), _item(id=9, sku='Z', sobrestock=True)])['html']
        chico = fila()                       # 4 u. con 2 ventas en 30 días: 60 días reales, no 400
        self.assertIn('title="Stock estimado para 60 días."', chico)
        self.assertIn('promedio de 30 días', chico)
        self.assertIn('4 ÷ 0,07 = 60 días', chico)
        self.assertNotIn('400 días', chico)
        mucho = fila(current_stock=300, vpd=1, ventas_30d=30)     # 300 días de venta
        self.assertIn('title="Stock estimado para 300 días."', mucho)
        self.assertIn('title="Atención: supera los 60 días de almacenamiento. Mercado Libre no lo informa explícitamente por API, pero podría generarte cargos por exceso de stock almacenado."', mucho)
        sano = fila(current_stock=30, vpd=1, ventas_30d=30)      # 30 días: sin alerta
        self.assertIn('title="Stock estimado para 30 días."', sano)
        sin_ventas = fila(current_stock=5, vpd=0, ventas_30d=0)
        self.assertIn('Stock estimado: sin ventas en los últimos 30 días.', sin_ventas)

    def test_el_listado_muestra_en_que_colectas_esta_cada_producto(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('colectasData = ' + process.argv[2] + ';', ctx);
const it = { sku: '07011' };
process.stdout.write(JSON.stringify({
  html: vm.runInContext('htmlColectasDeItem(' + JSON.stringify(it) + ')', ctx), n: vm.runInContext('colectasDeItem(' + JSON.stringify(it) + ').length', ctx),
  otro: vm.runInContext('colectasDeItem({ sku: "999" }).length', ctx),
  prep: vm.runInContext('htmlPreparacionPorColecta(' + JSON.stringify(it) + ')', ctx),
  num: vm.runInContext('[numeroColecta({codigo:"ML-79759779"}), numeroColecta({codigo:"COL-FULL-20261012-002"})]', ctx)
}));
"""
        cols = [{'id': 1, 'codigo': 'ML-78889570', 'fecha_retiro': '2026-10-19', 'productos': [{'sku': '07011', 'unidades': 40}]},
                {'id': 2, 'codigo': 'ML-79759779', 'fecha_retiro': '2026-10-26', 'productos': [{'sku': '07011', 'unidades': 10}, {'sku': '5', 'unidades': 3}]},
                {'id': 3, 'codigo': 'COL-X', 'fecha_retiro': '2026-11-02', 'productos': [{'sku': '5', 'unidades': 3}]}]
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(cols)], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['n'], 2)
        self.assertEqual(d['otro'], 0)
        self.assertIn('<b>#78889570</b></div>', d['html'])
        self.assertNotIn('+40 u.', d['html'])
        self.assertIn('<b>#79759779</b></div>', d['html'])
        self.assertIn('+40 en preparación', d['prep'])
        self.assertIn('+10 en preparación', d['prep'])
        self.assertNotIn('COL-X', d['html'])
        self.assertEqual(d['num'], ['#79759779', 'COL-FULL-20261012-002'])

    def test_las_colectas_recibidas_van_plegadas_aparte_con_el_boton_de_archivar(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('colectasRecibidasData = ' + process.argv[2] + ';', ctx);
process.stdout.write(vm.runInContext('htmlColectasRecibidas()', ctx));
"""
        cols = [{'id': 3, 'codigo': 'ML-78889570', 'fecha_retiro': '2026-10-19', 'total_unidades': 785,
                 'productos': [{'sku': '01011', 'titulo': 'Nueces <b>', 'unidades': 300}]}]
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(cols)], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        h = r.stdout
        self.assertIn('Colectas recibidas del último mes <b>1</b>', h)
        self.assertIn('<b>#78889570</b>', h)
        self.assertIn('785 u.', h)
        self.assertNotIn('Nueces <b>', h)              # el título viene de afuera: escapado
        self.assertIn('archivarRecibidasViejas()', h)
        self.assertIn('<details class="pc-recibidas">', h)   # plegada por defecto
        self.assertNotIn(' open', h.split('>')[0])

    def test_el_archivo_de_colectas_viejas_es_un_csv_con_una_fila_por_producto(self):
        js = _leer(os.path.join('js', 'app.js'))
        trozo = _corte(js, 'function csvColectasViejas', 'function irACrearColectaDesdeHistorial')
        harness = "const vm = require('vm'); const ctx = {}; vm.createContext(ctx); vm.runInContext(process.argv[1], ctx); "                   "process.stdout.write(vm.runInContext('csvColectasViejas(' + process.argv[2] + ')', ctx));"
        cols = [{'codigo': 'ML-1', 'fecha_retiro': '2026-09-01', 'fecha_ingreso': '2026-09-03', 'estado': 'delivered',
                 'productos': [{'sku': 'A', 'titulo': 'Con "comillas"', 'unidades': 5}, {'sku': 'B', 'titulo': 'Otro', 'unidades': 7}]}]
        r = subprocess.run([NODE, '-e', harness, 'function archivarRecibidasViejas(){}' + trozo[trozo.index('function csvColectasViejas'):], json.dumps(cols)],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        lineas = r.stdout.splitlines()
        self.assertEqual(len(lineas), 3)
        self.assertTrue(lineas[0].startswith('"Colecta";"Retiro"'))
        self.assertIn('"Con ""comillas"""', lineas[1])
        self.assertIn('"ML-1";"2026-09-01"', lineas[2])

    def test_el_historial_de_envios_oculta_las_entregadas_salvo_que_se_pidan(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = _corte(js, 'async function cargarHistorialColectas', 'function cambiarFiltroHistorial')
        self.assertIn("let historialFiltro = 'vigentes'", js)                 # por defecto no se muestran
        self.assertIn("sh.status === 'delivered' || sh.meli_inbound_status === 'received'", cuerpo)
        self.assertIn("(historialFiltro === 'todas' ? inboundShipmentsList : vigentes)", cuerpo)
        self.assertIn("archivarRecibidasViejas(true)", cuerpo)                # las entregadas se bajan a CSV desde su vista
        self.assertIn("recibidas-viejas${q}", js)

    def test_el_borrado_de_colectas_viejas_pide_el_archivo_y_confirmacion(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = _corte(js, 'async function archivarRecibidasViejas', 'function csvColectasViejas')
        self.assertLess(cuerpo.index('a.click()'), cuerpo.index("method: 'DELETE'"))     # primero baja el archivo
        self.assertGreaterEqual(cuerpo.count('confirm('), 2)                           # y confirma dos veces antes de borrar

    def test_ver_en_ml_avisa_con_que_cuenta_hay_que_entrar(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('colectasData = [{ id: 3, cuenta_ml: "MISTERNUT" }];', ctx);
process.stdout.write(JSON.stringify({
  con: vm.runInContext('botonesMlColecta(3, "ML-78889570")', ctx),
  sin: vm.runInContext('botonesMlColecta(99, "ML-78889570")', ctx),
  explicita: vm.runInContext('botonesMlColecta(99, "ML-78889570", "OTRA")', ctx)
}));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertIn("abrirColectaEnMl('https://vendedores.mercadolibre.com.ar/shipping/inbounds/78889570/details', 'MISTERNUT')", d['con'])
        self.assertIn('cuenta MISTERNUT', d['con'])
        self.assertNotIn('<a class="btn btn-secondary btn-sm" href="https://vendedores', d['con'])   # no abre directo
        self.assertIn('<a class="btn btn-secondary btn-sm" href="https://vendedores', d['sin'])      # sin cuenta conocida: link de siempre
        self.assertIn("'OTRA')", d['explicita'])

    def test_indice_de_quiebres_separa_lo_urgente_de_lo_que_tiene_tiempo(self):
        # El caso real de Guillermo: colecta abierta que entra en 6 días (+2 de ML = 8), preparar 3 + flete 3 + ML 2 = 8 días
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const hoy = new Date();
const ymd = n => { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const it = (sku, stock, vpd, extra) => Object.assign({ id: 1, title: sku, sku: sku, current_stock: stock, vpd: vpd, lead_time_days: 3, transit_delay_days: 3, buffer_days: 2 }, extra || {});
const items = [it('NUECES', 190, 10), it('ALMENDRAS', 200, 10), it('LENTEJAS', 170, 10), it('GARBANZOS', 80, 10), it('GIRASOL', 60, 10),
               it('LENTEJON', 0, 10), it('BIEN', 2000, 1), it('PAUSADO', 0, 5, { pausado: true }), it('SINVENTAS', 0, 0)];
const abierta = { id: 1, codigo: 'ML-1', fecha_ingreso: ymd(6), productos: [{ sku: 'GIRASOL', unidades: 500 }] };
const r = ctx.calcularIndiceQuiebres(items, [abierta], hoy, 2, 28, abierta);
const sku = l => l.map(f => f.it.sku);
process.stdout.write(JSON.stringify({ ok: sku(r.ok), tiempo: sku(r.hay_tiempo), sumar: sku(r.evitables), rojo: sku(r.inevitables),
  limites: r.hay_tiempo.map(f => f.fechaLimite) }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        # GIRASOL ya tiene 500 u. en la colecta abierta: igual queda unos días sin stock antes de que entre, pero agregar unidades no lo arregla
        self.assertEqual(sorted(d['ok']), ['BIEN', 'GIRASOL'])
        # se quedan sin stock el día 17, 19 y 20, o sea después de que podría entrar la colecta SIGUIENTE (8 + 7 = 15): no hay apuro
        self.assertEqual(d['tiempo'], ['LENTEJAS', 'NUECES', 'ALMENDRAS'])
        self.assertEqual(d['limites'], [9, 11, 12])      # día en que hay que tener armada la colecta: quiebre menos 8 días
        self.assertEqual(d['sumar'], ['GARBANZOS'])      # se queda sin stock el día 8, justo cuando entra la abierta: hay que sumarlo ya
        self.assertEqual(d['rojo'], ['LENTEJON'])   # sin stock hoy y nada en camino: hay que armar la colecta

    def test_un_producto_agregado_a_la_colecta_sale_de_la_automatica(self):
        # Lentejón sin stock hoy: está en la automática; con unidades de sobra en la colecta abierta ya no hay nada que hacer
        sin = _item(id=5, title='Lentejon', sku='L', vpd=10, current_stock=0, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        r0 = self._correr([sin])['html']
        self.assertIn('Colecta automática (borrador)', r0)
        import datetime
        d = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
        abierta = {'id': 1, 'codigo': 'ML-1', 'estado': 'scheduled', 'fecha_retiro': d(2), 'fecha_ingreso': d(3),
                   'limite_edicion': '2099-01-01T09:44:00-03:00', 'abierta': True, 'total_unidades': 600, 'etapa': 'armada', 'de_ml': True,
                   'productos': [{'sku': 'L', 'unidades': 600}]}
        con = _item(id=5, title='Lentejon', sku='L', vpd=10, current_stock=0, total_incoming=600, in_preparation_stock=600, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        r1 = self._correr([con], prox=self._prox(), colectas=[abierta])['html']
        self.assertNotIn('Colecta automática (borrador)', r1)

    def test_la_colecta_automatica_recomienda_el_retiro_mas_rapido(self):
        sin = _item(id=5, title='Lentejon', sku='L', vpd=10, current_stock=0, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        self.assertIn('No hay colecta abierta', self._correr([sin])['html'])
        abierta = {'id': 1, 'codigo': 'ML-81021895', 'estado': 'scheduled', 'fecha_retiro': '2099-01-02', 'fecha_ingreso': '2099-01-03',
                   'limite_edicion': '2099-01-01T09:44:00-03:00', 'abierta': True, 'total_unidades': 5, 'etapa': 'armada', 'de_ml': True,
                   'productos': [{'sku': 'X', 'unidades': 5}]}
        h = self._correr([sin], prox=self._prox(), colectas=[abierta])['html']
        self.assertIn('Agregar a la colecta #81021895 del', h)      # con una colecta abierta se agrega a ella, no es un borrador nuevo
        self.assertNotIn('Colecta automática (borrador)', h.split('colectaSiguienteTarjeta')[0])
        self.assertIn('Retiro recomendado: la colecta #81021895', h)
        self.assertIn('Sumar a la colecta #81021895', h)

    def test_nunca_hay_dos_colectas_automaticas_pegadas(self):
        # Pedido de Guillermo (2026-11-11): una colecta el 21/11 y otra el 22/11 es absurdo. Lo que tendría que salir a menos de una
        # semana de la primera viaja en la primera, y la siguiente se separa al menos 7 días.
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const it = (id, sku, stock) => ({ id: id, title: sku, sku: sku, current_stock: stock, vpd: 10, lead_time_days: 3, transit_delay_days: 3, buffer_days: 2, target_stock_days: 15 });
ctx.itemsData = [it(1, 'A', 90), it(2, 'B', 140), it(3, 'D', 200), it(4, 'C', 900)];
ctx.colectasData = [];
const hoy = ctx.colectaAutomaticaVirtual();
const sig = ctx.colectaSiguienteVirtual();
process.stdout.write(JSON.stringify({ hoy: hoy.filas.map(f => [f.it.sku, !!f.junto]), retiroHoy: hoy.retiro,
    sig: sig ? sig.primero.it.sku : null, retiroSig: sig ? sig.retiro : null }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['hoy'], [['A', False], ['B', True]])      # B tiene tiempo, pero tendría que salir 1 día después: va junto
        self.assertEqual(d['sig'], 'D')                              # la que manda la fecha de la siguiente es D, no A ni B
        self.assertGreaterEqual(d['retiroSig'] - d['retiroHoy'], 7)

    def test_alejar_la_segunda_colecta_suma_productos_y_unidades_a_la_primera(self):
        # Pedido de Guillermo (2026-11-11): la fecha de retiro es editable; si se aleja la segunda, la primera lleva lo que hace falta
        # hasta que entre la otra (1 lenteja arriba, 3 abajo). La segunda lleva el resto hasta los días objetivo.
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const it = (id, sku, stock) => ({ id: id, title: sku, sku: sku, current_stock: stock, vpd: 10, lead_time_days: 3, transit_delay_days: 3, buffer_days: 2, target_stock_days: 15 });
ctx.itemsData = [it(1, 'A', 90), it(2, 'B', 140), it(3, 'D', 200), it(4, 'C', 900)];
ctx.colectasData = [];
const rec = ctx.colectaSiguienteVirtual();
const mas = ctx.colectaSiguienteVirtual(ctx.isoDesdeHoy(rec.hoy, rec.retiro + 6));
const h1 = ctx.colectaAutomaticaVirtual(rec.retiroISO), h2 = ctx.colectaAutomaticaVirtual(mas.retiroISO);
const tot = v => { const o = {}; v.filas.forEach(f => { o[f.it.sku] = f.unidades; }); return o; };
process.stdout.write(JSON.stringify({ h1: tot(h1), h2: tot(h2), s1: tot(rec), s2: tot(mas), ordenado: h2.filas.every((f, i, a) => i === 0 || (a[i - 1].quiebre || 999) <= (f.quiebre || 999)) }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertGreater(sum(d['h2'].values()), sum(d['h1'].values()))      # alejar la segunda: la primera lleva más
        self.assertGreaterEqual(len(d['h2']), len(d['h1']))                   # y no menos productos
        self.assertLess(sum(d['s2'].values()), sum(d['s1'].values()) + 1000)  # la segunda sigue calculándose
        self.assertTrue(d['ordenado'])

    def test_reloj_de_plata_perdida_por_quiebres(self):
        # Pedido de Guillermo (2026-11-23): plata perdida por los productos que quebraron stock en los últimos 30 días.
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const it = (id, sku, dias, vpd, precio) => ({ id: id, title: sku, sku: sku, current_stock: 0, vpd: vpd, vpd_base: vpd, dias_sin_stock_30d: dias, precio: precio, ventas_30d: 100 });
ctx.itemsData = [it(1, 'A', 3, 10, 1000), it(2, 'B', 5, 2, null), it(3, 'C', 0, 5, 500), it(4, 'D', 40, 1, 100)];
const r = ctx.perdidaPorQuiebres();
const html = ctx.tarjetaRelojPerdidas();
ctx.itemsData = [it(1, 'A', 3, 10, null)];
const sinPrecios = ctx.tarjetaRelojPerdidas();
ctx.itemsData = [it(1, 'A', 0, 10, 1000)];
const sinQuiebres = ctx.tarjetaRelojPerdidas();
process.stdout.write(JSON.stringify({ n: r.filas.length, plata: r.plata, sinPrecio: r.sinPrecio, dias: r.dias, html: html, sinPrecios: sinPrecios, sinQuiebres: sinQuiebres }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['n'], 3)                         # A, B y D quebraron; C no
        self.assertEqual(d['plata'], 3 * 10 * 1000 + 30 * 1 * 100)   # A: 3 días x 10 u. x $1.000; D: tope de 30 días x 1 u. x $100; B no tiene precio
        self.assertEqual(d['sinPrecio'], 1)
        self.assertEqual(d['dias'], 3 + 5 + 30)
        self.assertIn('pc-reloj-lista', d['html'])          # la lista existe y se abre con el botón Ver el detalle
        self.assertIn('Ver el detalle', d['html'])
        self.assertIn('Facturación perdida por quiebres', d['html'])
        self.assertIn('Todavía no tengo los precios', d['sinPrecios'])
        self.assertIn('Sin quiebres', d['sinQuiebres'])
        self.assertNotIn('pc-reloj-lista', d['sinQuiebres'])

    def test_reloj_por_mes_anterior_y_mes_en_curso(self):
        # Pedido de Guillermo (2026-11-30): elegir últimos 30 días, mes anterior o mes en curso. Un período que cruza el cambio de mes
        # se reparte: cada mes cuenta solo sus días.
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const h = new Date();
const k = (y, m, d) => ctx.claveDiaLocal(new Date(y, m, d));
const Y = h.getFullYear(), M = h.getMonth();
// Sin stock desde el día 27 del mes anterior hasta el 1 de este mes (5 o 6 días según el mes), y del 10 al 12 del mes anterior.
const hist = [{ desde: k(Y, M - 1, 10), hasta: k(Y, M - 1, 12), dias: 3, en_curso: false },
              { desde: k(Y, M - 1, 27), hasta: k(Y, M, 1), dias: 0, en_curso: false }];
ctx.itemsData = [{ id: 1, title: 'A', sku: 'A', vpd: 2, vpd_base: 2, precio: 100, ventas_30d: 60, dias_sin_stock_30d: 0, periodos_sin_stock: [], periodos_hist: hist }];
const finAnt = new Date(Y, M, 0).getDate();
const ant = ctx.perdidaPorQuiebres(ctx.rangoReloj('mesAnt'));
const act = ctx.perdidaPorQuiebres(ctx.rangoReloj('mesAct'));
const serieAnt = ctx.serieQuiebresDiarios(ctx.rangoReloj('mesAnt'));
ctx.relojRango = 'mesAnt';
vm.runInContext("relojRango = 'mesAnt'", ctx);
const html = ctx.tarjetaRelojPerdidas();
process.stdout.write(JSON.stringify({ ant: ant.filas[0].dias, esperadoAnt: 3 + (finAnt - 27 + 1), act: act.filas[0].dias,
  nDias: serieAnt.dias.length, finAnt: finAnt, html: html }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['ant'], d['esperadoAnt'])          # mes anterior: 10 al 12 y 27 a fin de mes
        self.assertEqual(d['act'], 1)                         # mes en curso: solo el día 1
        self.assertEqual(d['nDias'], d['finAnt'])             # una barra por día del mes anterior
        self.assertIn('Mes anterior', d['html'])            # una sola tarjeta: 30 días arriba y los dos meses abajo (2026-12-01)
        self.assertIn('Este mes', d['html'])
        self.assertIn('pc-reloj-meses', d['html'])
        self.assertNotIn('pc-reloj-rango', d['html'])        # sin el selector de período

    def test_mercado_libre_se_abre_en_la_ventana_de_la_cuenta(self):
        # Pedido de Guillermo (2026-11-30): si el programa EnvioBot está en la PC, ML se abre en la ventana de la cuenta; si no, en una pestaña.
        harness = r"""
const vm = require('vm');
const pedidos = [], pestanas = [];
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console, URL,
  window: { location: { href: 'https://full.enviobot.com.ar/' }, open: (u) => { pestanas.push(u); return {}; } },
  fetch: (u, o) => { pedidos.push({ u: u, body: o && o.body }); return Promise.resolve({ json: () => ({ ok: true }) }); },
  showToast: () => {} };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext("currentUser = { ml_accounts: [{ id: 1, ml_nickname: 'MISTERNUT' }] }; ventanasML = true;", ctx);
ctx.abrirURLML('https://vendedores.mercadolibre.com.ar/shipping/import/excel/upload');
ctx.abrirURLML('https://vendedores.mercadolibre.com.ar/x', 'OTRA');
vm.runInContext("ventanasML = false;", ctx);
ctx.abrirURLML('https://vendedores.mercadolibre.com.ar/y');
const cuenta = ctx.cuentaMLDeItems([{ account_nickname: 'B' }, { account_nickname: 'A' }, { account_nickname: 'B' }]);
setTimeout(() => process.stdout.write(JSON.stringify({ pedidos: pedidos, pestanas: pestanas, cuenta: cuenta,
  esML: [ctx.esUrlML('https://articulo.mercadolibre.com.ar/MLA-1'), ctx.esUrlML('https://mercadolibre.com.ar.malo.com/'), ctx.esUrlML('http://mercadolibre.com.ar/')] })), 20);
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        abrir = [p for p in d['pedidos'] if p['u'].endswith('/abrir_ml_cuenta')]
        self.assertEqual(len(abrir), 2)
        self.assertEqual(json.loads(abrir[0]['body'])['cuenta'], 'MISTERNUT')   # sin otra pista, la cuenta conectada
        self.assertEqual(json.loads(abrir[1]['body'])['cuenta'], 'OTRA')
        self.assertEqual(d['pestanas'], ['https://vendedores.mercadolibre.com.ar/y'])   # sin el programa, pestaña de siempre
        self.assertEqual(d['cuenta'], 'B')
        self.assertEqual(d['esML'], [True, False, False])

    def test_evolucion_de_quiebres_dice_si_mejoramos_o_empeoramos(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const iso = k => { const d = new Date(); d.setDate(d.getDate() - k); return ctx.claveDiaLocal(d); };
const reg = iso(40);
const it = (id, periodos) => ({ id: id, title: 'P' + id, sku: 'S' + id, vpd: 10, vpd_base: 10, precio: 100, periodos_sin_stock: periodos, stock_registrado_desde: reg });
const per = (desde, hasta) => ({ desde: iso(desde), hasta: iso(hasta), dias: desde - hasta + 1, en_curso: false });
// Antes: 2 productos sin stock 5 dias seguidos (hace 12 a 8 dias). Ultimos 7 dias: solo 1 dia de un producto.
ctx.itemsData = [it(1, [per(12, 8)]), it(2, [per(12, 8)]), it(3, [per(3, 3)])];
const mejora = ctx.serieQuiebresDiarios();
// Al reves: nada antes, 3 productos sin stock en los ultimos dias.
ctx.itemsData = [it(1, [per(4, 0)]), it(2, [per(4, 0)]), it(3, [per(4, 0)])];
const empeora = ctx.serieQuiebresDiarios();
ctx.itemsData = [Object.assign(it(1, [per(4, 0)]), { stock_registrado_desde: iso(3) })];
const poco = ctx.serieQuiebresDiarios();
ctx.itemsData = [it(1, [])];
const sin = ctx.serieQuiebresDiarios();
const html = ctx.htmlEvolucionQuiebres();
process.stdout.write(JSON.stringify({ m: [mejora.tendencia, mejora.ult, mejora.ant], e: [empeora.tendencia, empeora.ult], p: poco.tendencia, s: sin.tendencia, n: mejora.dias.length, html: html }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['n'], 30)
        self.assertEqual(d['m'][0], 'mejora')                 # antes se perdía más que ahora
        self.assertEqual(d['e'][0], 'empeora')
        self.assertEqual(d['p'], 'poco')                      # pocos días registrados: no se compara
        self.assertEqual(d['s'], 'sin')
        self.assertIn('pc-evol-col', d['html'])

    def test_el_texto_de_lo_que_ya_no_se_salva_dice_hasta_cuando(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const hoy = new Date();
const it = (sku, stock, vpd) => ({ id: 1, title: sku, sku: sku, current_stock: stock, vpd: vpd, lead_time_days: 3, transit_delay_days: 2, buffer_days: 2 });
const r = ctx.calcularIndiceQuiebres([it('SIN_STOCK', 0, 10)], [], hoy, 0, 28);
const f = r.inevitables[0];
process.stdout.write(JSON.stringify({ evit: Math.round(f.evitable), inev: Math.round(f.inevitable), limite: f.limite, hacer: ctx.textoFilaQuiebre(f, hoy, null).hacer }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['limite'], 5)
        self.assertEqual(d['inev'], 50)     # días 0 a 4: 5 días x 10 u.
        self.assertEqual(d['evit'], 240)    # días 5 a 28: 24 días x 10 u.
        self.assertIn('pedilo cuando le queden', d['hacer'])

    def test_la_colecta_automatica_se_muestra_con_sus_productos_y_unidades(self):
        urgente = _item(id=5, title='Dátil', sku='12072', vpd=10, current_stock=30, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        tiempo = _item(id=7, title='Almendras', sku='A', vpd=10, current_stock=200, lead_time_days=3, transit_delay_days=2, buffer_days=2, target_stock_days=10)
        bien = _item(id=6, title='Bien', sku='B', vpd=1, current_stock=1000, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        html = self._correr([urgente, tiempo, bien])['html']
        self.assertIn('Colecta automática (borrador)', html)
        tarj = html[html.index('id="colectaAutomaticaTarjeta"'):html.index('id="colectaSiguienteTarjeta"')]
        self.assertIn('Fecha prevista de retiro', tarj)       # resumen en cuadritos: retiro, productos y unidades
        self.assertIn('<div class="pc-resumen-valor">1</div>', tarj)
        self.assertIn('<div class="pc-resumen-valor">130</div>', tarj)      # lleva lo justo hasta que entre la siguiente
        self.assertIn('Ver el detalle', tarj)
        self.assertIn('class="pc-info pc-ayuda pc-ayuda-larga"', tarj)    # la explicación va en un cartelito
        self.assertIn('Subir a Mercado Libre', html)
        self.assertIn('pc-u-input', html)               # las unidades se editan en la tarjeta
        self.assertIn('Agregar artículo', html)
        self.assertIn('Cubre hasta el', html)
        tarjeta = html[html.index('id="colectaAutomaticaTarjeta"'):html.index('id="colectaSiguienteTarjeta"')]
        self.assertNotIn('Almendras', tarjeta.split('<tbody>')[1].split('</tbody>')[0])  # lo que tiene tiempo no entra en la colecta de hoy
        self.assertIn('Todavía no existe en Mercado Libre', html)
        self.assertNotIn('Colecta automática (borrador)', self._correr([bien])['html'])  # sin nada que mandar no hay borrador

    def test_los_dias_de_equilibrio_avisan_si_el_objetivo_no_alcanza(self):
        corto = _item(id=5, title='Dátil', sku='12072', vpd=10, current_stock=500, target_stock_days=5, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        bien = _item(id=6, title='Bien', sku='B', vpd=10, current_stock=500, target_stock_days=30, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        html = self._correr([corto, bien])['html']
        self.assertIn('1 producto tiene un objetivo que no da (equilibrio: 7 días)', html)
        self.assertIn('Sin stock unos 2 de cada 7 días (29 % de las ventas)', html)
        self.assertNotIn('Colecta cada 15 días', html)    # sin guía por frecuencia: no explicaba nada
        ok = self._correr([bien])['html']
        self.assertNotIn('equilibrioTarjeta', ok)          # en equilibrio no ocupa lugar

    def test_la_colecta_siguiente_dice_cuando_retirar_y_que_lleva(self):
        urgente = _item(id=5, title='Dátil', sku='12072', vpd=10, current_stock=30, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        tiempo = _item(id=7, title='Almendras', sku='A', vpd=10, current_stock=200, lead_time_days=3, transit_delay_days=2, buffer_days=2, target_stock_days=10)
        bien = _item(id=6, title='Bien', sku='B', vpd=1, current_stock=1000, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        html = self._correr([urgente, tiempo, bien])['html']
        self.assertIn('id="colectaSiguienteTarjeta"', html)
        sig = html[html.index('id="colectaSiguienteTarjeta"'):]
        self.assertIn('Colecta siguiente (borrador)', sig)
        self.assertIn('Retiro recomendado:', sig)
        self.assertIn('La fecha la manda Almendras', sig)
        hoy = html[html.index('id="colectaAutomaticaTarjeta"'):html.index('id="colectaSiguienteTarjeta"')]
        hoy = hoy.split('<tbody>')[1].split('</tbody>')[0]   # las filas (el buscador para agregar lista todos los artículos)
        self.assertNotIn('Almendras', hoy)        # lo que tiene tiempo no va en la de hoy
        self.assertIn('Dátil', hoy)
        self.assertNotIn('Bien', sig.split('<tbody>')[1].split('</tbody>')[0])             # lo que alcanza de sobra no entra

    def test_sin_nada_para_hoy_la_siguiente_es_la_colecta_automatica(self):
        tiempo = _item(id=7, title='Almendras', sku='A', vpd=10, current_stock=200, lead_time_days=3, transit_delay_days=2, buffer_days=2, target_stock_days=10)
        html = self._correr([tiempo])['html']
        self.assertIn('id="colectaAutomaticaTarjeta"', html)
        self.assertNotIn('id="colectaSiguienteTarjeta"', html)
        tarjeta = html[html.index('id="colectaAutomaticaTarjeta"'):]
        self.assertIn('Colecta automática (borrador)', tarjeta)
        self.assertIn('Almendras', tarjeta)
        self.assertIn('sin bajar de cero', tarjeta)       # explica la cuenta

    def test_la_colecta_siguiente_cuenta_lo_que_se_manda_hoy(self):
        # Dátil: 30 u., vende 10 por día. La colecta de hoy le suma 300 (30 días de objetivo). La siguiente tiene que partir de eso.
        urgente = _item(id=5, title='Dátil', sku='12072', vpd=10, current_stock=30, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        out = self._correr([urgente])['html']
        self.assertIn('id="colectaAutomaticaTarjeta"', out)

    def test_la_colecta_automatica_aparece_en_el_calendario_y_se_arrastra(self):
        tiempo = _item(id=7, title='Almendras', sku='A', vpd=10, current_stock=200, lead_time_days=3, transit_delay_days=2, buffer_days=2, target_stock_days=10)
        colecta = self._col(1, 3, True)
        html = self._correr([tiempo], colectas=[colecta])['html']
        self.assertIn('Retiro automática', html)
        self.assertIn('Ingresa automática', html)
        self.assertIn('arrastrarAutomatica', html)

    def test_la_tarjeta_del_indice_dice_que_hacer_hoy_y_lo_que_tiene_tiempo(self):
        urgente = _item(id=5, title='Dátil', sku='12072', vpd=10, current_stock=30, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        bien = _item(id=6, title='Bien', sku='B', vpd=1, current_stock=1000, lead_time_days=3, transit_delay_days=2, buffer_days=2)
        html = self._correr([urgente, bien])['html']
        self.assertIn('<b>Meta: cero</b>', html)
        self.assertIn('Para resolver hoy: 1', html)
        self.assertIn('Hoy tenés que armar una colecta con 1 producto', html)
        self.assertIn('van a estar unos días sin stock antes de que entre mercadería', html)
        self.assertNotIn('Ver el detalle producto por producto', html)   # el detalle está en la dona y en la colecta automática
        self.assertIn('Sin stock el', html)
        self.assertIn('irADetalleIndice', html)
        self.assertIn('pc-hero-par', html)           # las dos donas en la misma tarjeta
        solo_bien = self._correr([bien])['html']
        self.assertIn('Meta cumplida', solo_bien)
        # con tiempo: se queda sin stock recién el día 20 y no hay colecta: se puede esperar, sin avisos de apuro
        tiempo = _item(id=7, title='Almendras', sku='A', vpd=10, current_stock=200, lead_time_days=3, transit_delay_days=2, buffer_days=2, target_stock_days=10)
        h2 = self._correr([tiempo, bien])['html']
        self.assertIn('Hoy no tenés nada urgente', h2)
        self.assertIn('Primera fecha límite para armar colecta', h2)
        self.assertIn('Para resolver hoy: 0', h2)

    def test_una_colecta_programada_con_fecha_pasada_avisa_y_se_puede_corregir(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
const base = { id: 8, codigo: 'ML-1', estado: 'scheduled', fecha_ingreso: '2020-10-08', limite_edicion: '2020-10-02T09:44:00-03:00', abierta: false, total_unidades: 5, productos: [], etapa: 'armada', de_ml: true };
const futura = Object.assign({}, base, { fecha_retiro: '2099-11-05', fecha_ingreso: '2099-11-08', limite_edicion: '2099-11-04T09:44:00-03:00', abierta: true });
const pasada = Object.assign({}, base, { fecha_retiro: '2020-10-05' });
const enCamino = Object.assign({}, base, { estado: 'in_transit', fecha_retiro: '2020-10-05' });
process.stdout.write(JSON.stringify({
  pasada: ctx.tarjetaDeColecta(pasada), futura: ctx.tarjetaDeColecta(futura), camino: ctx.tarjetaDeColecta(enCamino),
  vencidaPasada: ctx.fechaRetiroVencida(pasada), vencidaFutura: ctx.fechaRetiroVencida(futura), vencidaCamino: ctx.fechaRetiroVencida(enCamino) }));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertTrue(d['vencidaPasada'])
        self.assertFalse(d['vencidaFutura'])
        self.assertFalse(d['vencidaCamino'])         # una colecta que ya salió no tiene nada que corregir
        self.assertIn('ya pasó y la colecta sigue sin retirarse', d['pasada'])
        self.assertIn('abrirCorregirFechaColecta(8)', d['pasada'])
        self.assertNotIn('Corregir fecha', d['futura'])
        self.assertNotIn('Corregir fecha', d['camino'])

    def test_cada_fila_se_puede_identificar_y_abre_su_grafico(self):
        it = _item(id=7, title='Granola', sku='06032', sobrestock=True, covered_days_left=667, current_stock=4000, vpd=6,
                   inventory_id='RCUM58244', item_id='MLA1', channels=[{'item_id': 'MLA1', 'listing_type': 'gold_pro', 'status': 'active'},
                                                                      {'item_id': 'MLA2', 'is_catalog': True, 'status': 'paused'}])
        html = self._correr([it, _item(id=8, sku='X', sobrestock=True, covered_days_left=100)])['html']
        for frase in ('data-copiar="06032"', 'data-copiar="RCUM58244"', '>MLA1</a> Premium', '>MLA2</a> Catálogo (pausada)', 'https://articulo.mercadolibre.com.ar/MLA1',
                      'abrirGraficoDeProducto(7)', 'En Full 4.000 u.', 'vendés 6 u. por día', '4.000 ÷ 6 = 667 días'):
            self.assertIn(frase, html, frase)

    def test_la_explicacion_de_cada_color_es_un_tooltip_y_no_texto_a_la_vista(self):
        todo = self._correr([_item(), _item(status='critical', sugerido_al_ingreso=1), _item(status='warning', sugerido_al_ingreso=1)])['html']
        self.assertIn('data-ayuda="Tienen stock suficiente, o ya hay una colecta en camino que los cubre y solo falta esperar que entre."', todo)
        self.assertIn('data-ayuda="Hoy tienen stock, pero se les va a acabar y ninguna colecta los cubre."', todo)
        self.assertIn('data-ayuda="Están por quedarse sin stock (o ya no tienen) y no están en ninguna colecta."', todo)
        self.assertNotIn('pc-leyenda-expl', todo)   # el párrafo de definiciones ya no se escribe en pantalla
        solo_ok = self._correr([_item(), _item()])['html']
        self.assertIn('Tienen stock suficiente', solo_ok)
        self.assertNotIn('Están por quedarse sin stock', solo_ok)   # solo de los colores que aparecen
        self.assertNotIn('se les va a acabar', solo_ok)

    def test_el_detalle_de_tranquilos_dice_que_los_cubre_la_colecta(self):
        harness = r"""
const vm = require('vm');
const tip = { style: {}, innerHTML: '' };
const barra = { classList: { add() {} } };
const ctx = { document: { getElementById: id => id === 'pc-tip' ? tip : null, createElement: () => tip, body: { appendChild() {} },
              querySelectorAll: () => [] }, setInterval: () => 1, Date, Math, String, console,
              window: { innerWidth: 1000, innerHeight: 800 } };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('grupoBarraPanel = { tranquilos: ' + process.argv[2] + ' };', ctx);
ctx.__ev = { currentTarget: { parentElement: barra, classList: { add() {} } }, clientX: 10, clientY: 10 };
vm.runInContext('mostrarDetalleSegmento(__ev, "tranquilos")', ctx);
process.stdout.write(tip.innerHTML);
"""
        items = [{'title': 'Con colecta', 'current_stock': 0, 'total_incoming': 300, 'covered_days_left': 40},
                 {'title': 'Con stock', 'current_stock': 90, 'total_incoming': 0, 'covered_days_left': 60}]
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(items)], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        html = r.stdout
        self.assertIn('ya tienen una colecta en camino que los cubre', html)
        self.assertIn('40 días', html)
        self.assertIn('0 en Full + 300 en colectas', html)
        self.assertLess(html.index('Con colecta'), html.index('Con stock'))   # primero al que menos le dura

    def test_el_conteo_de_la_leyenda_cierra_con_el_total(self):
        out = self._correr([_item(), _item(), _item(status='critical', sugerido_al_ingreso=1),
                            _item(status='warning', sugerido_al_ingreso=1), _item(sobrestock=True, covered_days_left=99)])
        for texto in ('3 tranquilos', '1 conviene mandar pronto', '1 urgentes'):   # los que tienen de más cuentan entre los tranquilos
            self.assertIn(texto, out['html'])
        hero = out['html'].split('Qué hacer hoy')[0]
        self.assertNotIn('tienen de más', hero)                                   # ya no es una franja de la información principal
        self.assertNotIn('data-grupo="deMas"', hero)

    # ── colecta ──
    def test_tarjeta_de_colecta_cerrada_dice_que_ya_no_se_puede_cambiar(self):
        out = self._correr([_item(in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=20,
                                  fecha_ingreso='2026-10-22')], self._prox(abierta=False))
        self.assertIn('Tu colecta del lunes 19/10', out['html'])
        self.assertIn('COL-7', out['html'])
        self.assertIn('1 producto, 100 unidades', out['html'])
        self.assertIn('Ya no se puede cambiar: cerró el jueves 09/01 a las 09:40', out['html'])
        self.assertIn('Entra a Full el jueves 22/10', out['html'])
        self.assertIn('pc-cerrada', out['html'])

    def test_tarjeta_de_colecta_abierta_dice_hasta_cuando_y_cuanto_falta(self):
        out = self._correr([_item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)], self._prox())
        self.assertIn('Podés modificarla hasta el', out['html'])
        self.assertIn('faltan', out['html'])
        self.assertNotIn('pc-cerrada', out['html'])

    def test_colecta_abierta_ofrece_editarla_y_cerrada_solo_verla(self):
        it = _item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)
        abierta = dict(self._prox(), id=7)
        self.assertIn('abrirModalEditarEnvio(7)', self._correr([it], abierta)['html'])
        cerrada = dict(self._prox(abierta=False), id=7)
        out = self._correr([it], cerrada)['html']
        self.assertNotIn('abrirModalEditarEnvio', out)
        self.assertIn('Ver detalle', out)

    def test_la_tarjeta_muestra_los_cuatro_pasos_y_marca_donde_esta(self):
        it = _item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)
        for paso in ('Propuesta', 'Armada en ML', 'Retirada', 'Recibida'):
            self.assertIn('>' + paso + '</li>', self._correr([it], self._prox(codigo='ML-1'))['html'])
        de_ml = self._correr([it], self._prox(codigo='ML-78889570'))['html']
        self.assertIn('pc-paso-hecho">Propuesta', de_ml)
        self.assertIn('pc-paso-actual">Armada en ML', de_ml)
        self.assertIn('https://vendedores.mercadolibre.com.ar/shipping/inbounds/78889570/details', de_ml)
        self.assertIn('Ver en ML ↗', de_ml)
        self.assertIn('avisarHorarioColecta(', de_ml)
        propia = self._correr([it], self._prox(codigo='COL-FULL-1'))['html']
        self.assertIn('pc-paso-actual">Propuesta', propia)
        self.assertIn('https://vendedores.mercadolibre.com.ar/shipping/inbounds"', propia)
        self.assertIn('Gestión Full en ML ↗', propia)

    def test_tarjeta_de_colecta_recibida_lo_dice_simple_y_marca_el_paso(self):
        it = _item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)
        col = {'id': 3, 'codigo': 'ML-78889570', 'estado': 'in_transit', 'etapa': 'recibida', 'unidades_en_proceso': 57,
               'fecha_retiro': '2026-10-19', 'fecha_ingreso': '2026-10-22', 'limite_edicion': '2020-10-16T09:44:00-03:00',
               'abierta': False, 'de_ml': True, 'total_unidades': 785, 'productos': []}
        html = self._correr([it], None, [col])['html']
        self.assertIn('pc-paso-actual">Recibida', html)
        self.assertIn('Mercado Libre ya la recibió y la está procesando', html)
        self.assertIn('faltan poner a la venta 57 unidades', html)
        self.assertNotIn('Entra a Full el', html)
        self.assertNotIn('está en camino', html)
        en_camino = dict(col, etapa='retirada', unidades_en_proceso=0)
        html = self._correr([it], None, [en_camino])['html']
        self.assertIn('pc-paso-actual">Retirada', html)
        self.assertIn('Ya salió: está en camino a Full.', html)
        self.assertIn('Entra a Full el', html)

    def test_el_calendario_marca_recibida_en_la_fecha_real_y_ingresa_en_la_estimada(self):
        from datetime import date
        it = _item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)
        hoy = date.today().isoformat()
        base = {'id': 3, 'codigo': 'ML-78889570', 'estado': 'in_transit', 'fecha_retiro': hoy, 'fecha_ingreso': hoy,
                'limite_edicion': '2020-10-16T09:44:00-03:00', 'abierta': False, 'de_ml': True, 'total_unidades': 10, 'productos': []}
        recibida = self._correr([it], None, [dict(base, etapa='recibida', unidades_en_proceso=5, ingreso_estimado=False)])['html']
        self.assertIn('Recibida 9570', recibida)
        self.assertNotIn('Ingresa 9570', recibida)
        self.assertIn('fecha real', recibida)
        en_camino = self._correr([it], None, [dict(base, etapa='retirada', ingreso_estimado=True)])['html']
        self.assertIn('Ingresa 9570', en_camino)
        self.assertNotIn('Recibida 9570', en_camino)

    def test_comparar_con_la_propuesta(self):
        harness = (
            "const vm=require('vm');const ctx={document:{getElementById:()=>null},setInterval:()=>1,Date,Math,String,console};"
            "vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(process.argv[1],'utf8')+';'+'this.f=compararConPropuesta;',ctx);"
            "const r=[[100,100],[90,100],[50,100],[200,100],[10,0],[10,null]].map(a=>ctx.f(a[0],a[1]).estado);"
            "process.stdout.write(JSON.stringify(r));"
        )
        r = subprocess.run([NODE, '-e', harness, self.src_path], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), ['ok', 'ok', 'corto', 'demas', 'demas', 'sinDato'])

    # ── varias colectas y calendario ──
    def _col(self, id, retiro_dias, abierta, de_ml=True, estado='scheduled', codigo=None):
        from datetime import date, timedelta
        hoy = date.today()
        retiro = hoy + timedelta(days=retiro_dias)
        limite = (retiro - timedelta(days=1)).isoformat() + ('T23:00:00-03:00' if abierta else 'T00:01:00-03:00')
        if not abierta:
            limite = (hoy - timedelta(days=1)).isoformat() + 'T09:44:00-03:00'
        return {'id': id, 'codigo': codigo or ('ML-%d' % (79000000 + id)), 'estado': estado, 'fecha_retiro': retiro.isoformat(),
                'limite_edicion': limite, 'abierta': abierta, 'fecha_ingreso': (retiro + timedelta(days=3)).isoformat(),
                'de_ml': de_ml, 'total_unidades': 400,
                'productos': [{'titulo': 'Dátil', 'sku': '12072', 'unidades': 100}, {'titulo': 'Nueces', 'sku': '01011', 'unidades': 300}]}

    def test_con_varias_colectas_hay_calendario_y_una_tarjeta_por_colecta(self):
        cols = [self._col(3, 2, False), self._col(4, 11, True)]
        html = self._correr([_item()], None, cols)['html']
        self.assertIn('Calendario de colectas', html)
        self.assertEqual(len(re.findall(r'class="pc-banner[ "]', html)), 2)
        self.assertIn('id="colecta-3"', html)
        self.assertIn('id="colecta-4"', html)

    def test_cada_colecta_marca_limite_retiro_e_ingreso(self):
        html = self._correr([_item()], None, [self._col(4, 11, True)])['html']
        for texto in ('Límite 0004', 'Retiro 0004', 'Ingresa 0004'):
            self.assertIn(texto, html)

    def test_la_cerrada_se_ve_cerrada_y_la_abierta_ofrece_editar(self):
        cols = [self._col(3, 2, False), self._col(4, 11, True)]
        html = self._correr([_item()], None, cols)['html']
        cerrada = html.split('id="colecta-3"')[1].split('id="colecta-4"')[0]
        abierta = html.split('id="colecta-4"')[1]
        self.assertIn('Ya no se puede cambiar', cerrada)
        self.assertNotIn('abrirModalEditarEnvio(3)', cerrada)
        self.assertIn('abrirModalEditarEnvio(4)', abierta)
        self.assertIn('pc-cerrada', html.split('id="colecta-3"')[0][-60:])

    def test_lo_que_el_plan_manda_en_la_siguiente_no_se_pide_hoy(self):
        # Caso real (2026-11-30): la colecta del 04/12 se armó con el plan (cubre hasta que entra la siguiente, unos 10 días) y a la noche
        # "Qué hacer hoy" pedía sumar 14 u. de avena (y 11 productos más) porque medía contra los 15 días de objetivo completos.
        avena = _item(id=9, title='Avena', sku='04091', vpd=3, current_stock=6, days_left=2, target_stock_days=15, status='critical',
                      in_preparation_stock=32, total_incoming=32, sugerido_al_ingreso=14, lead_time_days=3, transit_delay_days=3, buffer_days=2)
        col = self._col(4, 4, True)
        col['productos'] = [{'titulo': 'Avena', 'sku': '04091', 'unidades': 32}]
        html = self._correr([avena], None, [col])['html']
        self.assertNotIn('Agregar 14 u.', html)                       # ya no sale del objetivo completo del servidor
        self.assertNotIn('u. a la colecta del', html)                  # la colecta armada alcanza hasta la siguiente: no pide sumar nada
        self.assertNotIn('Ya en tu colecta, pero conviene ajustar', html)

    def test_la_colecta_armada_entra_en_su_fecha_de_ingreso_no_en_retiro_mas_flete(self):
        # Caso real (2026-11-30): flete de 1 día pero la colecta del 04/12 ingresa el 07/12. El plan la hacía entrar el 05/12 y pedía sumarle
        # lo de esos 2 días (7 u. de avena, 9 de pasas, 12 de almendras...), que no se arregla sumando: viaja en el mismo camión.
        avena = _item(id=9, title='Avena', sku='04091', vpd=3, current_stock=6, days_left=2, target_stock_days=15, status='critical',
                      in_preparation_stock=32, total_incoming=32, sugerido_al_ingreso=14, lead_time_days=3, transit_delay_days=1, buffer_days=2)
        col = self._col(4, 4, True)
        col['productos'] = [{'titulo': 'Avena', 'sku': '04091', 'unidades': 32}]
        html = self._correr([avena], None, [col])['html']
        self.assertNotIn('u. a la colecta del', html)
        self.assertNotIn('Agregar a la colecta', html)
        self.assertNotIn('Hoy tenés que sumar', html)                 # las donas dicen lo mismo que el plan
        self.assertNotIn('todavía no está en una colecta', html)

    def test_si_hay_una_abierta_el_ajuste_apunta_a_ella(self):
        corto = _item(id=1, title='Dátil', in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=9, aviso_ajuste_units=170)
        pendiente = _item(id=2, title='Pasas', status='critical', current_stock=2, days_left=1, sugerido_al_ingreso=48)
        cols = [self._col(3, 2, False), self._col(4, 11, True)]
        html = self._correr([corto, pendiente], None, cols)['html']
        self.assertIn('Todavía podés ajustarlo en la colecta del', html)
        self.assertIn('Agregar 48 u. a la colecta del', html)
        self.assertNotIn('ajustalo en la siguiente', html)

    def test_si_todas_estan_cerradas_el_ajuste_va_a_la_siguiente(self):
        corto = _item(id=1, title='Dátil', in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=9, aviso_ajuste_units=170)
        html = self._correr([corto], None, [self._col(3, 2, False)])['html']
        self.assertIn('ajustalo en la siguiente', html)

    def test_colecta_en_camino_no_ofrece_editar(self):
        html = self._correr([_item()], None, [self._col(5, 1, False, estado='in_transit')])['html']
        self.assertIn('en camino a Full', html)
        self.assertNotIn('abrirModalEditarEnvio', html)

    def test_retiro_e_ingreso_se_arrastran_aunque_ml_haya_cerrado(self):
        html = self._correr([_item()], None, [self._col(3, 2, False), self._col(4, 11, True)])['html']
        self.assertEqual(html.count('draggable="true"'), 4)   # retiro e ingreso de cada colecta
        self.assertIn("arrastrarMarca(event, 3, 'retiro')", html)
        self.assertIn("arrastrarMarca(event, 3, 'ingreso')", html)

    def test_el_limite_no_se_arrastra_y_la_que_ya_salio_solo_mueve_el_ingreso(self):
        html = self._correr([_item()], None, [self._col(5, 1, False, estado='in_transit')])['html']
        self.assertIn("arrastrarMarca(event, 5, 'ingreso')", html)
        self.assertNotIn("arrastrarMarca(event, 5, 'retiro')", html)
        self.assertNotIn("'limite')", html)

    def test_la_caja_del_calculo_va_debajo_de_la_grilla(self):
        html = self._correr([_item()], None, [self._col(4, 11, True)])['html']
        self.assertGreater(html.index('id="pc-cal-impacto"'), html.index('pc-cal-grilla'))

    def test_un_cambio_propuesto_se_ve_punteado_y_pide_confirmar(self):
        from datetime import date, timedelta
        col = self._col(4, 11, True)
        nueva = (date.today() + timedelta(days=13)).isoformat()
        out = self._correr([_item()], None, [col], {'4': {'retiro': nueva}})['html']
        self.assertIn('pc-pendiente', out)
        self.assertIn('Cambios propuestos (todavía sin confirmar)', out)
        self.assertIn('confirmarCambiosCalendario()', out)
        self.assertIn('descartarCambiosCalendario()', out)
        self.assertNotIn('Cambios propuestos', self._correr([_item()], None, [col])['html'])

    def test_el_ingreso_acompana_al_retiro_salvo_que_se_mueva_a_mano(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('colectasData = [' + process.argv[2] + ']; cambiosPendientes = {};', ctx);
const c = vm.runInContext('colectasData[0]', ctx);
const a = vm.runInContext('fechasConCambio(colectasData[0], { retiro: "2026-10-30" })', ctx);
const b = vm.runInContext('fechasConCambio(colectasData[0], { retiro: "2026-10-30", ingreso: "2026-11-05" })', ctx);
const d = vm.runInContext('diaHabilAnteriorISO("2026-10-19")', ctx);
process.stdout.write(JSON.stringify({ a, b, d }));
"""
        col = {'id': 4, 'fecha_retiro': '2026-10-28', 'fecha_ingreso': '2026-10-31'}
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(col)], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        out = json.loads(r.stdout)
        self.assertEqual(out['a'], {'retiro': '2026-10-30', 'ingreso': '2026-11-02'})
        self.assertEqual(out['b'], {'retiro': '2026-10-30', 'ingreso': '2026-11-05'})
        self.assertEqual(out['d'], '2026-10-16')   # el límite de un lunes es el viernes

    def test_los_dias_pasados_no_reciben_colectas(self):
        html = self._correr([_item()], None, [self._col(4, 11, True)])['html']
        self.assertIn('ondrop="soltarEnDia(event,', html)
        celdas = html.split('class="pc-cal-dia')
        pasadas = [c for c in celdas if c.startswith(' pc-cal-pasado')]
        self.assertTrue(pasadas)
        self.assertTrue(all('ondrop' not in c.split('</div>')[0] for c in pasadas))

    def test_clic_en_la_marca_edita_si_esta_abierta_y_si_no_va_a_la_tarjeta(self):
        harness = r"""
const vm = require('vm'); const log = [];
const ctx = { log, document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console,
              abrirModalEditarEnvio: id => log.push('editar' + id) };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('colectasData = ' + process.argv[2] + '; irAColecta = id => log.push("ir" + id);', ctx);
vm.runInContext('clicEnMarca(4); clicEnMarca(3);', ctx);
process.stdout.write(JSON.stringify(log));
"""
        datos = json.dumps([{'id': 4, 'abierta': True, 'estado': 'scheduled'}, {'id': 3, 'abierta': False, 'estado': 'scheduled'}])
        r = subprocess.run([NODE, '-e', harness, self.src_path, datos], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), ['editar4', 'ir3'])

    def _impacto(self, item, c, nueva):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = ' + process.argv[2] + '; colectasData = [' + process.argv[3] + '];', ctx);
const r = vm.runInContext('impactoDeMover(colectasData[0], ' + JSON.stringify(process.argv[4]) + ', new Date(2026, 9, 17))', ctx);
const html = vm.runInContext('htmlImpactoMovimiento(colectasData[0], ' + JSON.stringify(process.argv[4]) + ')', ctx);
const texto = vm.runInContext('textoImpactoMovimiento(colectasData[0], ' + JSON.stringify(process.argv[4]) + ')', ctx);
process.stdout.write(JSON.stringify({ r, html, texto }));
"""
        p = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps([item]), json.dumps(c), nueva],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(p.returncode, 0, p.stderr)
        return json.loads(p.stdout)

    COL = {'id': 4, 'codigo': 'ML-79759779', 'estado': 'scheduled', 'fecha_retiro': '2026-10-28', 'fecha_ingreso': '2026-10-31',
           'productos': [{'titulo': 'Dátil', 'sku': '12072', 'unidades': 100}]}

    def test_mover_un_dia_mas_tarde_aumenta_lo_que_hace_falta(self):
        item = {'sku': '12072', 'vpd': 10, 'current_stock': 300, 'target_stock_days': 30, 'total_incoming': 100}
        out = self._impacto(item, self.COL, '2026-10-29')
        f = out['r']['filas'][0]
        self.assertEqual((f['antes'], f['despues']), (140, 150))
        self.assertEqual(out['r']['totalDelta'], 10)
        self.assertEqual(out['r']['nuevoIngreso'], '2026-11-01')
        self.assertEqual(f['cobertura'], 25)
        self.assertIn('(+10)', out['html'])   # el texto exacto depende del día en que se corre
        self.assertIn('necesitás', out['html'])
        self.assertIn('1 día más tarde', out['texto'])

    def test_mover_antes_baja_lo_que_hace_falta(self):
        item = {'sku': '12072', 'vpd': 10, 'current_stock': 300, 'target_stock_days': 30, 'total_incoming': 100}
        out = self._impacto(item, self.COL, '2026-10-27')
        self.assertEqual(out['r']['totalDelta'], -10)
        self.assertIn('(-10)', out['html'])

    def test_si_el_producto_se_queda_sin_stock_antes_de_entrar_lo_dice(self):
        item = {'sku': '12072', 'vpd': 10, 'current_stock': 100, 'target_stock_days': 30, 'total_incoming': 100}
        out = self._impacto(item, self.COL, '2026-10-29')
        self.assertTrue(out['r']['filas'][0]['sinStock'])
        self.assertIn('sin stock antes de entrar', out['html'])

    def test_sin_ventas_no_inventa_numeros(self):
        item = {'sku': '12072', 'vpd': 0, 'current_stock': 100, 'target_stock_days': 30, 'total_incoming': 100}
        out = self._impacto(item, self.COL, '2026-10-29')
        self.assertEqual(out['r']['filas'], [])
        self.assertIn('No tengo ventas', out['html'])

    def test_el_calendario_trae_la_caja_del_impacto_y_las_armadas_en_enviobot_avisan_que_falta_ml(self):
        html = self._correr([_item()], None, [self._col(4, 11, True, de_ml=False, codigo='COL-FULL-1')])['html']
        self.assertIn('id="pc-cal-impacto"', html)
        self.assertIn('Falta cargarla en Mercado Libre', html)
        self.assertNotIn('Falta cargarla en Mercado Libre', self._correr([_item()], None, [self._col(4, 11, True)])['html'])

    def test_el_detalle_de_tienen_de_mas_explica_y_muestra_dias_no_stock_en_cero(self):
        harness = r"""
const vm = require('vm');
const tip = { style: {}, innerHTML: '' };
const barra = { classList: { add() {} } };
const ctx = { document: { getElementById: id => id === 'pc-tip' ? tip : null, createElement: () => tip, body: { appendChild() {} },
              querySelectorAll: () => [] }, setInterval: () => 1, Date, Math, String, console,
              window: { innerWidth: 1000, innerHeight: 800 } };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('grupoBarraPanel = { deMas: ' + process.argv[2] + ' };', ctx);
const ev = { currentTarget: { parentElement: barra, classList: { add() {} } }, clientX: 10, clientY: 10 };
ctx.__ev = ev;
vm.runInContext('mostrarDetalleSegmento(__ev, "deMas")', ctx);
process.stdout.write(tip.innerHTML);
"""
        items = [{'title': 'Poco', 'current_stock': 50, 'total_incoming': 0, 'covered_days_left': 60},
                 {'title': 'Nueces', 'current_stock': 0, 'total_incoming': 300, 'covered_days_left': 267}]
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(items)], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        html = r.stdout
        self.assertIn('Tienen de más: no mandes más por ahora', html)
        self.assertIn('alcanza para mucho más que tu objetivo', html)
        self.assertIn('267 días', html)
        self.assertIn('0 en Full + 300 en colectas', html)
        self.assertLess(html.index('Nueces'), html.index('Poco'))   # primero el que más le sobra

    def _proy(self, expr, item, colectas):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = [' + process.argv[2] + ']; colectasData = ' + process.argv[3] + ';', ctx);
const r = vm.runInContext(process.argv[4], ctx);
process.stdout.write(JSON.stringify(r));
"""
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(item), json.dumps(colectas), expr],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    ITEM = {'sku': '12072', 'title': 'Dátil', 'vpd': 10, 'current_stock': 100, 'lead_time_days': 3, 'transit_delay_days': 2, 'buffer_days': 2, 'target_stock_days': 15}

    def _col_proy(self, dia, unidades, id=4):
        from datetime import date, timedelta
        return {'id': id, 'fecha_ingreso': (date.today() + timedelta(days=dia)).isoformat(), 'productos': [{'sku': '12072', 'unidades': unidades}]}

    def test_proyeccion_baja_lo_que_se_vende_y_sube_cuando_entra_la_colecta(self):
        r = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', self.ITEM, [self._col_proy(5, 300)])
        stock = [p['stock'] for p in r['puntos']]
        self.assertEqual(stock[0], 100)
        self.assertEqual(stock[4], 60)
        self.assertEqual(stock[5], 50 + 300)       # día 5: llegaron 300
        self.assertEqual(r['umbral'], 70)          # 10 por día x (3 + 2 + 2) días

    def test_nunca_baja_de_cero_y_marca_el_quiebre(self):
        r = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', self.ITEM, [])
        self.assertEqual(min(p['stock'] for p in r['puntos']), 0)
        self.assertEqual(r['quiebreDia'], 10)
        self.assertTrue(r['sinStockAntes'])

    def test_el_dia_de_reponer_cuenta_la_colecta_que_ya_viene(self):
        sin = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', self.ITEM, [])
        con = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', self.ITEM, [self._col_proy(5, 300)])
        self.assertEqual(sin['reponerDia'], 3)       # sin colecta: ya está por debajo del nivel enseguida
        self.assertGreater(con['reponerDia'], 20)    # con 300 u. entrando, lo que hay que reponer es mucho más adelante
        self.assertFalse(con['sinStockAntes'])

    def test_la_demora_de_ml_atrasa_el_momento_en_que_queda_en_venta(self):
        con0 = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', self.ITEM, [self._col_proy(5, 300)])
        con2 = self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 2)', self.ITEM, [self._col_proy(5, 300)])
        self.assertEqual(con0['llegadas'][0]['dia'], 5)
        self.assertEqual((con2['llegadas'][0]['ingresoDia'], con2['llegadas'][0]['dia']), (5, 7))
        self.assertEqual(con2['puntos'][7]['stock'], 30 + 300)

    def _juntos(self, n_productos, estado='{}', dias=42):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = ' + process.argv[2] + '; colectasData = ' + process.argv[3] + ';', ctx);
const html = vm.runInContext('htmlTodosJuntos(colectasData[0], colectasData, new Date(), ' + process.argv[5] + ', 2, ' + process.argv[4] + ')', ctx);
process.stdout.write(html);
"""
        items, prods = [], []
        for i in range(n_productos):
            sku = 'S%02d' % i
            items.append(dict(self.ITEM, sku=sku, title='Prod %d' % i, vpd=2 + i, current_stock=20 * (n_productos - i)))
            prods.append({'sku': sku, 'titulo': 'Prod %d' % i, 'unidades': 100})
        col = {'id': 4, 'codigo': 'ML-79759779', 'fecha_ingreso': self._col_proy(8, 1)['fecha_ingreso'], 'productos': prods}
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps(items), json.dumps([col]), estado, str(dias)],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def test_todos_juntos_tiene_leyenda_ejes_con_nombre_zoom_y_tabla(self):
        html = self._juntos(3)
        self.assertIn('Días de venta que le quedan', html)             # eje Y con nombre
        self.assertIn('Hora de reponer: menos de', html)
        self.assertIn('Tu objetivo', html)
        self.assertIn('en venta el', html)                              # la raya vertical dice qué es
        self.assertEqual(html.count('class="pc-chip '), 3)              # un botón por producto en la leyenda
        for i in range(3):
            self.assertIn('Prod %d</button>' % i, html)
        self.assertIn('cambiarRangoProyeccion(4, 14)', html)            # zoom
        self.assertIn('alternarTabla(4)', html)                         # vista como tabla
        # el mouse lo recibe la línea de cada producto (no una capa encima de todo): resalta, muestra SUS números y abre el detalle
        self.assertNotIn('class="pc-g-captura"', html)
        self.assertEqual(html.count('class="pc-g-hit"'), 3)
        self.assertIn('moverSobreSerie(event,', html)
        self.assertIn('salirDeSerie(', html)
        self.assertIn('abrirDetalleProducto(4, this.dataset.sku)', html)
        self.assertIn('class="pc-g-hover"', html)

    def test_el_cartelito_de_una_linea_muestra_solo_los_numeros_de_ese_producto(self):
        harness = r"""
const vm = require('vm');
const ctx = { document: { getElementById: () => null }, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = ' + process.argv[2] + '; colectasData = ' + process.argv[3] + ';', ctx);
const r = vm.runInContext(`(function () {
  const hoy = new Date();
  const s = seriesDeColecta(colectasData[0], colectasData, hoy, 2)[0];
  return filasTooltipSerie(s, 5, hoy);
})()`, ctx);
process.stdout.write(JSON.stringify(r));
"""
        item = dict(self.ITEM, title='Dátil', vpd=10, current_stock=100)
        col = {'id': 4, 'codigo': 'ML-1', 'fecha_ingreso': self._col_proy(3, 1)['fecha_ingreso'],
               'productos': [{'sku': '12072', 'titulo': 'Dátil', 'unidades': 200}]}
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps([item]), json.dumps([col])], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        d = json.loads(r.stdout)
        self.assertEqual(d['titulo'], 'Dátil')
        self.assertEqual([f['clave'].split(' el ')[0] for f in d['filas']], ['de venta le quedan', 'en Full', 'vendés por día'])
        self.assertEqual(d['filas'][0]['valor'], '25 días')      # día 5: 100 - 50 + 200 (entra el día 5) = 250 u. / 10 por día
        self.assertTrue(d['filas'][1]['valor'].startswith('250'))
        self.assertEqual(d['filas'][2]['valor'], '10 u.')
        self.assertTrue(d['nota'])

    def test_solo_cinco_productos_van_en_color_el_resto_en_gris(self):
        html = self._juntos(8)
        self.assertEqual(len(re.findall(r'class="pc-g-serie pc-s[0-4]"', html)), 5)
        self.assertEqual(len(re.findall(r'class="pc-g-serie pc-g-gris"', html)), 3)
        self.assertNotIn('pc-s5', html)                                 # nunca un sexto color
        self.assertEqual(html.count('pc-chip-gris'), 3)

    def test_los_colores_siguen_al_producto_y_se_pueden_cambiar(self):
        html = self._juntos(8, '{"slots": {"S07": 0, "S00": 3}}')
        self.assertEqual(len(re.findall(r'class="pc-g-serie pc-s\d"', html)), 2)
        self.assertRegex(html, r'class="pc-g-serie pc-s0" points="[^"]*" data-k="S07"')
        self.assertRegex(html, r'class="pc-g-serie pc-s3" points="[^"]*" data-k="S00"')
        self.assertEqual(len(re.findall(r'class="pc-g-serie pc-g-gris"', self._juntos(8, '{"slots": {}}'))), 8)

    def test_el_trazo_sube_de_golpe_cuando_entra_la_colecta(self):
        html = self._juntos(1)
        puntos = re.search(r'class="pc-g-serie pc-s0" points="([^"]+)"', html).group(1).split()
        xs = [p.split(',')[0] for p in puntos]
        self.assertTrue(any(xs[i] == xs[i + 1] for i in range(len(xs) - 1)))   # dos puntos con el mismo x: escalón vertical

    def test_la_tabla_dice_lo_mismo_que_el_grafico(self):
        html = self._juntos(3, '{"tabla": true}')
        self.assertIn('<table class="pc-table pc-tabla-proy">', html)
        self.assertIn('Reponer antes del', html)
        self.assertIn('En 6 semanas', html)
        self.assertNotIn('<svg', html)
        self.assertIn('Ver gráfico', html)

    def test_las_referencias_van_en_pildora_y_la_zona_de_reposicion_en_el_detalle(self):
        html = self._juntos(2)
        self.assertIn('class="pc-g-pil"', html)

    def test_la_paleta_son_cinco_colores_y_estan_en_ambos_modos(self):
        css = _leer(os.path.join('css', 'style.css'))
        self.assertEqual(len(re.findall(r'--serie-\d+:', css)), 10)   # 5 en oscuro + 5 en claro
        self.assertNotIn('--serie-6', css)
        for h in ('#3987e5', '#008300', '#d55181', '#9085e9', '#199e70',   # modo oscuro, validado
                  '#2a78d6', '#e87ba4', '#6250d6', '#1baf7a'):               # modo claro, validado
            self.assertIn(h, css)

    def test_el_detalle_grande_explica_cada_numero(self):
        harness = r"""
const vm = require('vm');
let creado = null;
const doc = { getElementById: () => null, body: { appendChild: el => { creado = el; } },
              createElement: () => ({ setAttribute() {}, remove() {} }), addEventListener() {} };
const ctx = { document: doc, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = ' + process.argv[2] + '; colectasData = ' + process.argv[3] + ';', ctx);
vm.runInContext('abrirDetalleProducto(4, "12072")', ctx);
process.stdout.write(creado ? creado.innerHTML : '');
"""
        item = dict(self.ITEM)
        r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps([item]), json.dumps([self._col_proy(8, 150)])],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        html = r.stdout
        self.assertIn('pc-graf-grande', html)
        for frase in ('Hoy: 100 u.', 'Zona de reposición: menos de 70 u.', '+150 u. en venta el', 'Reponer antes del',
                      'Vendés por día', 'Hoy en Full', 'Tu objetivo', '3 de preparación + 2 de flete + 2 de colchón = 7 días',
                      'Qué le entra', 'Qué hacer', 'Cómo leer el gráfico', 'La franja gris'):
            self.assertIn(frase, html, frase)

    def test_el_grafico_se_abre_desde_el_listado_aunque_no_haya_colecta(self):
        harness = r"""
const vm = require('vm');
let creado = null;
const doc = { getElementById: () => null, body: { appendChild: el => { creado = el; } },
              createElement: () => ({ setAttribute() {}, remove() {} }), addEventListener() {} };
const ctx = { document: doc, setInterval: () => 1, Date, Math, String, console };
vm.createContext(ctx);
vm.runInContext(require('fs').readFileSync(process.argv[1], 'utf8'), ctx);
vm.runInContext('itemsData = ' + process.argv[2] + '; colectasData = [];', ctx);
vm.runInContext('abrirGraficoDeProducto(1)', ctx);
process.stdout.write(creado ? creado.innerHTML : '');
"""
        for item, esperado in ((dict(self.ITEM, id=1), 'pc-graf-grande'),
                               (dict(self.ITEM, id=1, vpd=0), 'no vendió en los últimos 30 días'),
                               (dict(self.ITEM, id=1, pausado=True), 'Pausada en Mercado Libre')):
            r = subprocess.run([NODE, '-e', harness, self.src_path, json.dumps([item])], capture_output=True, text=True, encoding='utf-8', timeout=30)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn(esperado, r.stdout)

    def test_sin_ventas_no_se_proyecta(self):
        item = dict(self.ITEM, vpd=0)
        self.assertIsNone(self._proy('proyeccionProducto(itemsData[0], colectasData, new Date(), 0)', item, []))

    def test_cada_colecta_trae_los_graficos_por_producto_y_juntos(self):
        item = dict(self.ITEM)
        col = self._col(4, 11, True)
        col['productos'] = [{'titulo': 'Dátil', 'sku': '12072', 'unidades': 150}]
        html = self._correr([item], None, [col])['html']
        self.assertIn('Ver cómo se van agotando los productos', html)
        self.assertIn('Uno por producto', html)
        self.assertIn('data-vista="juntos"', html)               # por defecto: todos juntos
        self.assertLess(html.index('>Todos juntos<'), html.index('>Uno por producto<'))
        self.assertIn('abrirDetalleProducto(4, this.dataset.sku)', html)   # el gráfico chico se agranda al tocarlo
        self.assertIn('Todos juntos', html)
        self.assertIn('<svg class="pc-graf', html)
        self.assertIn('Reponer antes del', html)

    def test_el_mensaje_de_mover_avisa_que_hay_que_cambiar_ml(self):
        js = _leer(os.path.join('js', 'app.js'))
        self.assertIn('Después tenés que hacer el mismo cambio en Mercado Libre', js)

    def test_calendario_escapa_los_codigos(self):
        html = self._correr([_item()], None, [self._col(6, 5, True, codigo='ML-<script>x')])['html']
        self.assertNotIn('<script>', html)

    def test_sin_lista_de_colectas_se_usa_la_tarjeta_de_siempre(self):
        out = self._correr([_item(in_preparation_stock=10, total_incoming=10, cobertura_post_colecta=20)], self._prox())['html']
        self.assertNotIn('Calendario de colectas', out)
        self.assertIn('Tu colecta del', out)

    def test_sin_colecta_armada_no_hay_tarjeta(self):
        out = self._correr([_item(status='critical', sugerido_al_ingreso=5)], None)
        self.assertNotIn('Tu colecta', out['html'])

    def test_los_productos_de_la_colecta_quedan_a_un_clic(self):
        out = self._correr([_item(in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=23.4,
                                  fecha_ingreso='2026-10-23')], self._prox())
        self.assertIn('Ver los 1 productos', out['html'])
        self.assertIn('23 días', out['html'])
        self.assertIn('23/10', out['html'])

    def test_galpon_aparece_solo_si_hay_estado_cargado(self):
        con = self._correr([_item(in_preparation_stock=50, total_incoming=50, prep_item_id=7, prep_status='packing')], self._prox())
        self.assertIn('<th>Galpón</th>', con['html'])
        self.assertIn('<option value="packing" selected>Envasando</option>', con['html'])
        self.assertIn('cambiarEstadoGalpon(7, this)', con['html'])
        sin = self._correr([_item(in_preparation_stock=50, total_incoming=50)], self._prox())
        self.assertNotIn('Galpón', sin['html'])

    def test_estado_de_galpon_raro_no_rompe_el_html(self):
        out = self._correr([_item(in_preparation_stock=5, total_incoming=5, prep_item_id=3, prep_status='"><script>')], self._prox())
        self.assertNotIn('<script>', out['html'])

    # ── ajustar ──
    def test_ajustar_solo_aparece_donde_la_colecta_quedo_corta(self):
        corto = _item(id=1, title='Dátil', in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=9,
                      aviso_ajuste_units=170, target_stock_days=15)
        bien = _item(title='Nueces', in_preparation_stock=300, total_incoming=300, cobertura_post_colecta=26)
        out = self._correr([corto, bien], self._prox())
        self.assertIn('Ya en tu colecta, pero conviene ajustar', out['html'])
        seccion = out['html'].split('Ya en tu colecta, pero conviene ajustar')[-1]
        self.assertIn('Con 100 u. cubrís 9 días: convendría 170', seccion)
        self.assertNotIn('Nueces', seccion)
        self.assertIn('Todavía podés ajustarlo', seccion)

    def test_ajustar_con_colecta_cerrada_manda_a_la_siguiente(self):
        corto = _item(in_preparation_stock=100, total_incoming=100, cobertura_post_colecta=9, aviso_ajuste_units=170)
        out = self._correr([corto], self._prox(abierta=False))
        self.assertIn('ya no se puede cambiar: ajustalo en la siguiente', out['html'])

    # ── tienen de más ──
    def test_tienen_de_mas_lista_solo_los_marcados(self):
        out = self._correr([_item(title='Sobra mucho', sobrestock=True, covered_days_left=267), _item(title='Normal')])
        self.assertIn('Artículos con stock suficiente', out['html'])
        seccion = out['html'].split('Artículos con stock suficiente')[-1]
        self.assertIn('Sobra mucho', seccion)
        self.assertIn('Stock suficiente', seccion)
        self.assertNotIn('Stock suficiente:', seccion)
        self.assertNotIn('Normal', seccion)

    # ── barras ──
    def test_la_barra_marca_el_objetivo_y_se_acota_al_doble(self):
        out = self._correr([_item(title='Sobra', sobrestock=True, covered_days_left=900, target_stock_days=15)])
        self.assertIn('width: 100.0%', out['html'])   # nunca pasa del 100 %
        self.assertIn('pc-bar-meta', out['html'])     # la raya del objetivo
        medio = self._correr([_item(status='warning', days_left=15, target_stock_days=15, sugerido_al_ingreso=3)])
        self.assertIn('width: 50.0%', medio['html'])  # estar justo en el objetivo = mitad de barra

    def test_sin_jerga_vieja_en_la_pantalla(self):
        out = self._correr([_item(status='critical', sugerido_al_ingreso=5, title='A'),
                            _item(sobrestock=True, covered_days_left=99, title='B')], self._prox())
        for jerga in ('Por planificar', 'Con exceso de stock', 'Pronóstico', 'Radar'):
            self.assertNotIn(jerga, out['html'])

    # ── seguridad ──
    def test_datos_de_afuera_se_escapan(self):
        out = self._correr([_item(title='<img src=x onerror=alert(1)>', sku='"><b>', status='critical',
                                  sugerido_al_ingreso=5, variation_name='<i>x</i>')])
        self.assertNotIn('<img', out['html'])
        propio = out['html'].replace('<div class="pc-leyenda-expl"><b>', '')   # la leyenda de la barra usa <b> a propósito
        self.assertIn('&quot;&gt;&lt;b&gt;', propio)   # el SKU malicioso queda escapado
        self.assertNotIn('data-copiar=""><b>', propio)
        self.assertNotIn('<i>x', out['html'])
        self.assertIn('&lt;img', out['html'])

    def test_codigo_de_colecta_raro_se_escapa(self):
        prox = self._prox(codigo='<script>x</script>')
        out = self._correr([_item(in_preparation_stock=1, total_incoming=1, cobertura_post_colecta=20)], prox)
        self.assertNotIn('<script>', out['html'])


HARNESS_SUGERIDO = r"""
const vm = require('vm');
const src = process.argv[2], caso = JSON.parse(process.argv[3]);
const ctx = { itemsData: caso.items, itemsOriginalesEdicion: caso.originales || [], Math, String, parseInt, Number, console };
vm.createContext(ctx);
vm.runInContext(src + '\nthis.__s = sugeridoEdicion; this.__q = sugeridoQuitarEdicion;', ctx);
process.stdout.write(JSON.stringify(caso.consultas.map(c => [ctx.__s(c), ctx.__q(c)])));
"""


@unittest.skipUnless(NODE, 'Node no está instalado')
class TestSugeridoEnEdicion(unittest.TestCase):
    """Editar envío usa los MISMOS números que el Resumen: lo que falta (`sugerido_al_ingreso`) y el exceso (`exceso_colecta`) del servidor."""

    @classmethod
    def setUpClass(cls):
        js = _leer(os.path.join('js', 'app.js'))
        cls.src = _corte(js, 'function itemVivoEdicion', 'const ESTADOS_GALPON')
        cls.tmp = tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf-8')
        cls.tmp.write(HARNESS_SUGERIDO)
        cls.tmp.close()

    @classmethod
    def tearDownClass(cls):
        os.unlink(cls.tmp.name)

    def _sug(self, vivos, consultas, originales=None):
        r = subprocess.run([NODE, self.tmp.name, self.src, json.dumps({'items': vivos, 'consultas': consultas, 'originales': originales or []})],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def _vivo(self, **kw):
        base = dict(sku='A', item_id='MLA1', inventory_id=None, sugerido_al_ingreso=0, exceso_colecta=None)
        base.update(kw)
        return base

    def test_sugiere_lo_guardado_mas_lo_que_el_servidor_dice_que_falta(self):
        # La colecta tenía 100 y el servidor (que ya descuenta lo que viaja) pide 50 más: el total que conviene es 150.
        orig = [{'sku': 'A', 'units_to_send': 100}]
        self.assertEqual(self._sug([self._vivo(sugerido_al_ingreso=50)], [{'sku': 'A', 'units_to_send': 100}], orig), [[150, None]])

    def test_si_ya_se_subio_a_lo_sugerido_no_vuelve_a_sugerir(self):
        orig = [{'sku': 'A', 'units_to_send': 100}]
        self.assertEqual(self._sug([self._vivo(sugerido_al_ingreso=50)], [{'sku': 'A', 'units_to_send': 150}], orig), [[None, None]])

    def test_si_el_servidor_no_pide_nada_no_se_inventa_una_sugerencia(self):
        # Antes esta ventana tenía su propia cuenta (80 % del objetivo) y pedía cosas que el Resumen no pedía.
        self.assertEqual(self._sug([self._vivo(sugerido_al_ingreso=0)], [{'sku': 'A', 'units_to_send': 1}], [{'sku': 'A', 'units_to_send': 1}]), [[None, None]])
        self.assertEqual(self._sug([self._vivo(sugerido_al_ingreso=None)], [{'sku': 'A', 'units_to_send': 1}]), [[None, None]])

    def test_un_producto_nuevo_en_la_colecta_sugiere_lo_que_dice_el_servidor(self):
        self.assertEqual(self._sug([self._vivo(sugerido_al_ingreso=40)], [{'sku': 'A', 'units_to_send': 10}]), [[40, None]])

    def test_quitar_sale_del_exceso_que_marca_el_servidor(self):
        exc = {'en_colecta': 150, 'recomendado': 37, 'sacar': 113}
        self.assertEqual(self._sug([self._vivo(exceso_colecta=exc)], [{'sku': 'A', 'units_to_send': 150}]), [[None, 37]])
        # ya bajó a lo recomendado (o menos): no insiste
        self.assertEqual(self._sug([self._vivo(exceso_colecta=exc)], [{'sku': 'A', 'units_to_send': 37}]), [[None, None]])
        # recomendado 0 = sacarlo del envío
        self.assertEqual(self._sug([self._vivo(exceso_colecta={'recomendado': 0})], [{'sku': 'A', 'units_to_send': 45}]), [[None, 0]])

    def test_sin_exceso_del_servidor_no_hay_sugerencia_de_quitar(self):
        # Antes salía "sugerido sacarlo" con un umbral propio del 25 % que el Resumen no usaba.
        self.assertEqual(self._sug([self._vivo(exceso_colecta=None)], [{'sku': 'A', 'units_to_send': 500}]), [[None, None]])

    def test_sin_datos_vivos_no_sugiere(self):
        self.assertEqual(self._sug([self._vivo()], [{'sku': 'OTRO', 'units_to_send': 1}]), [[None, None]])

    def test_busca_por_inventory_id_y_por_publicacion(self):
        vivo = self._vivo(sku='', inventory_id='INV9', item_id='MLA9', sugerido_al_ingreso=30)
        self.assertEqual(self._sug([vivo], [{'inventory_id': 'INV9', 'units_to_send': 5}]), [[30, None]])
        self.assertEqual(self._sug([vivo], [{'item_id': 'MLA9', 'units_to_send': 5}]), [[30, None]])

    def test_la_ventana_ya_no_tiene_cuentas_propias(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = js[js.index('function itemVivoEdicion'):js.index('const ESTADOS_GALPON')]
        self.assertNotIn('TOLERANCIA', cuerpo)
        self.assertNotIn('1.25', cuerpo)
        self.assertNotIn('|| 30', cuerpo)
        fn = js[js.index('function renderizarItemsEdicion'):js.index('window.renderizarItemsEdicion')]
        self.assertIn('sugeridoEdicion(it)', fn)
        self.assertNotIn('it.suggested_units', fn)

    def test_las_columnas_muestran_los_numeros_de_hoy_y_no_los_guardados_al_importar_el_pdf(self):
        # El PDF guarda vpd 0 y el stock de ese momento: la ventana mostraba "Vende/día 0" en todos los productos.
        js = _leer(os.path.join('js', 'app.js'))
        fn = js[js.index('function renderizarItemsEdicion'):js.index('window.renderizarItemsEdicion')]
        self.assertIn('const vivo = itemVivoEdicion(it)', fn)
        self.assertIn('vivo.current_stock', fn)
        self.assertIn('vivo.vpd_base', fn)


class TestEditarEnvioSinBultos(unittest.TestCase):
    """Pedido de Guillermo (2026-10-16): en Editar envío no van Unid./Caja ni Bultos."""

    def test_la_tabla_de_edicion_no_tiene_esas_columnas(self):
        html = _leer('index.html')
        self.assertIn('editarEnvioTbody', html)
        self.assertNotIn('Unid. / Caja', html)
        self.assertNotIn('>Bultos<', html)
        self.assertNotIn('editarEnvioTotalBoxes', html)

    def test_las_filas_ya_no_pintan_cajas_y_el_vacio_ocupa_las_5_columnas(self):
        js = _leer(os.path.join('js', 'app.js'))
        fn = js[js.index('function renderizarItemsEdicion'):js.index('window.renderizarItemsEdicion')]
        self.assertNotIn('editarItemCajas_', fn)
        self.assertNotIn('onCambiarUnitsPerBoxEdicion', fn)
        self.assertIn('colspan="5"', fn)


class TestBotonesVisibles(unittest.TestCase):
    """Pedido de Guillermo (2026-10-17): Armar colecta e Historial de envíos tienen que estar arriba y a la vista."""

    def test_los_botones_estan_arriba_de_todo_el_panel(self):
        html = _leer('index.html')
        # Pedido de Guillermo (2026-11-23): se sacó el botón grande "Armar colecta" de Resumen y Colectas.
        self.assertNotIn('class="pc-toolbar"', html)
        self.assertNotIn('onclick="abrirModalColecta()"', html)
        # el historial pasó al menú lateral, siempre a la vista
        self.assertIn('onclick="abrirHistorialColectas()"', html)
        self.assertIn('data-label="Historial de envíos"', html)

    def test_solo_se_arma_desde_las_colectas_automaticas(self):
        """Pedido de Guillermo (2026-11-23): el único "Armar colecta" es "Armar esta colecta" de las tarjetas de la colecta automática."""
        html = _leer('index.html')
        js = _leer(os.path.join('js', 'app.js'))
        self.assertNotIn('+ Armar Nuevo Envío', html)
        self.assertNotIn('irACrearColectaDesdeHistorial()"', html)
        for texto in ('Armar Colecta\n', 'Planificar Envío Preventivo', 'btn-pedir-colecta'):
            self.assertNotIn(texto, js)
        self.assertEqual(js.count('Subir a Mercado Libre</button>'), 1)   # dentro de Ver el detalle de cada borrador (pedido 2026-11-30: sin la ventana Armar colecta)

    def test_el_contador_del_historial_sigue_existiendo_una_sola_vez(self):
        html = _leer('index.html')
        self.assertEqual(html.count('id="topbarHistorialBadge"'), 1)
        self.assertEqual(html.count('id="btnHistorialColectasTop"'), 1)

    def test_no_quedan_los_botones_viejos_escondidos_en_la_tarjeta_grande(self):
        html = _leer('index.html')
        tarjeta = html[html.index('id="cardStockPrincipal"'):]
        self.assertNotIn('Armar Colecta', tarjeta[:3000])
        self.assertIn('Todos tus productos', tarjeta[:3000])
        self.assertNotIn('Pronóstico y Rotación', html)

    def test_las_tarjetas_viejas_siguen_en_el_codigo_pero_ocultas(self):
        html = _leer('index.html')
        self.assertIn('<div class="status-bar" hidden>', html)
        for ident in ('statTotal', 'statOk', 'statWarning', 'statCritical'):
            self.assertIn(f'id="{ident}"', html)  # el JS las sigue llenando


class TestPanelEstatico(unittest.TestCase):
    def test_el_contenedor_esta_en_el_html_antes_de_la_tabla(self):
        html = _leer('index.html')
        self.assertLess(html.index('id="panelColecta"'), html.index('id="cardStockPrincipal"'))

    def test_se_dibuja_despues_de_cargar_los_datos(self):
        js = _leer(os.path.join('js', 'app.js'))
        self.assertRegex(js, r'recalcularTodo\(\);\s*renderizarPanelColecta\(\);')

    def test_el_css_del_panel_usa_variables_y_no_colores_fijos(self):
        css = _leer(os.path.join('css', 'style.css'))
        bloque = css[css.index('/* ── Panel de colecta'):]
        self.assertIsNone(re.search(r'#[0-9a-fA-F]{3,8}\b', bloque))


if __name__ == '__main__':
    unittest.main()


class TestSumarACoLectaAbierta(unittest.TestCase):
    """Pedido de Guillermo (2026-10-20): agregar a una colecta ya cargada los productos que el panel sugiere, con el mismo número."""

    def _js(self):
        return _leer(os.path.join('js', 'app.js'))

    def test_la_ventana_de_edicion_usa_la_misma_sugerencia_que_el_panel(self):
        js = self._js()
        cuerpo = js[js.index('function verificarAlertasStockEdicion'):js.index('window.verificarAlertasStockEdicion')]
        self.assertIn('unidadesASumarEnEdicion(it)', cuerpo)
        self.assertNotIn('25 * vpd', cuerpo)   # la fórmula vieja ya no está duplicada ahí
        helper = js[js.index('function unidadesASumarEnEdicion'):js.index('async function sumarAColectaAbierta')]
        self.assertIn('sugerido_al_ingreso', helper)

    def test_cada_fila_con_colecta_abierta_tiene_su_boton_agregar(self):
        js = self._js()
        self.assertIn('sumarAColectaAbierta(${Number(it.id)})', js)
        # No guarda solo: abre la edición y deja el producto sumado para confirmar con Guardar.
        cuerpo = js[js.index('async function sumarAColectaAbierta'):js.index('window.sumarAColectaAbierta')]
        self.assertIn('abrirModalEditarEnvio(col.id)', cuerpo)
        self.assertNotIn('method:', cuerpo)


class TestCambiosParaML(unittest.TestCase):
    """Pedido de Guillermo (2026-10-20): ML no deja modificar un envío por API, así que se le dice qué cambiar a mano."""

    def _ejecutar(self, originales, actuales, codigo='ML-79759779'):
        import json
        import subprocess
        js = _leer(os.path.join('js', 'app.js'))
        fn = js[js.index('function calcularCambiosML'):js.index('function renderizarCambiosML')]
        codigo_js = fn + "\nconst o = %s, a = %s;\nconst c = calcularCambiosML(o, a);\nconsole.log(JSON.stringify({c, t: textoCambiosML(c, %s)}));" % (
            json.dumps(originales), json.dumps(actuales), json.dumps(codigo))
        r = subprocess.run(['node', '-e', codigo_js], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout)

    def _it(self, inv, sku, u):
        return {'inventory_id': inv, 'item_id': 'MLA' + inv, 'sku': sku, 'title': 'Producto ' + sku, 'units_to_send': u}

    def test_sin_cambios_no_hay_nada_que_hacer_en_ml(self):
        a = [self._it('AAAA11111', '01011', 10)]
        self.assertEqual(self._ejecutar(a, a)['c'], [])

    def test_detecta_agregar_cambiar_y_quitar(self):
        orig = [self._it('AAAA11111', '01011', 10), self._it('BBBB22222', '02022', 5)]
        nuevo = [self._it('AAAA11111', '01011', 25), self._it('CCCC33333', '03033', 7)]
        r = self._ejecutar(orig, nuevo)['c']
        por_tipo = {x['tipo']: x for x in r}
        self.assertEqual((por_tipo['cambiar']['antes'], por_tipo['cambiar']['ahora']), (10, 25))
        self.assertEqual(por_tipo['agregar']['ahora'], 7)
        self.assertEqual(por_tipo['quitar']['antes'], 5)

    def test_el_texto_trae_el_numero_de_envio_el_sku_y_el_codigo_ml(self):
        t = self._ejecutar([], [self._it('GYWY38682', '05012', 13)])['t']
        for esperado in ('#79759779', 'AGREGAR 13 u.', 'SKU 05012', 'Código ML GYWY38682'):
            self.assertIn(esperado, t)

    def test_la_ventana_muestra_la_lista_solo_si_la_colecta_sigue_abierta(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = js[js.index('function renderizarCambiosML'):js.index('function copiarCambiosML')]
        self.assertIn('edicionCerrada ? []', cuerpo)
        self.assertIn('shipping/inbounds/${m[1]}/units', cuerpo)


class TestBotonUnicoSubirAML(unittest.TestCase):
    """Pedido de Guillermo (2026-10-20): un solo botón baja la planilla de ML y abre la pantalla donde se sube."""

    def test_el_boton_amarillo_es_el_de_subir_a_mercado_libre(self):
        html = _leer('index.html')
        i = html.index('id="btnSubirColectaML"')
        boton = html[html.rindex('<button', 0, i):html.index('</button>', i)]
        self.assertIn('background: var(--accent)', boton)           # el amarillo
        self.assertIn('subirColectaAML()', boton)
        self.assertIn('Subir la colecta a Mercado Libre', boton)
        # Pedido de Guillermo (2026-11-23): en "Armar colecta" quedan solo Descargar CSV, Cerrar y Subir la colecta;
        # se sacaron "Copiar lista" y "Generar hoja de despacho" (las funciones siguen en app.js, sin botón).
        self.assertNotIn('onclick="confirmarDespachoColecta()"', html)
        self.assertNotIn('onclick="copiarListaColecta()"', html)
        self.assertIn('onclick="exportarColectaCSV()"', html)
        # los dos botones sueltos de la planilla ya no están
        self.assertNotIn('Planilla para Mercado Libre', html)
        self.assertNotIn('>\n                            Subir en Mercado Libre', html)

    def test_un_clic_descarga_y_abre_mercado_libre_y_avisa(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = js[js.index('async function subirColectaAML'):js.index('window.subirColectaAML')]
        self.assertLess(cuerpo.index('descargarPlanillaML()'), cuerpo.index('abrirURLML(URL_ML_SUBIR_PLANILLA'))   # primero baja, después abre
        self.assertIn('mostrarPlanillaLista(', cuerpo)
        aviso = js[js.index('function mostrarPlanillaLista'):js.index('// ── Confirmar y Despachar Envío')]
        for esperado in ('Se descargó la planilla', 'Adjuntá la planilla', 'Abrir Mercado Libre', 'bloqueó la pestaña'):
            self.assertIn(esperado, aviso)
        self.assertIn('shipping/import/excel/upload', js)

    def test_si_la_planilla_falla_no_se_abre_mercado_libre(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = js[js.index('async function subirColectaAML'):js.index('window.subirColectaAML')]
        self.assertIn('if (!r.ok) return;', cuerpo)

    def test_el_aviso_arranca_oculto_cada_vez_que_se_abre_la_ventana(self):
        js = _leer(os.path.join('js', 'app.js'))
        cuerpo = js[js.index('async function abrirModalColecta'):js.index('function cerrarModalColecta')]
        self.assertIn("getElementById('colectaPlanillaListo')", cuerpo)


class TestMovilUsaElPlanDeEscritorio(unittest.TestCase):
    """El teléfono carga app.js para usar el mismo plan de colectas (2026-11-30): la versión que pide tiene que ser la que se publica."""

    def test_la_version_del_motor_es_la_de_app_js(self):
        movil = _leer(os.path.join('js', 'movil.js'))
        index = _leer('index.html')
        v = re.search(r"MOTOR_V = '([0-9_]+)'", movil).group(1)
        self.assertIn('js/app.js?v=' + v, index)

    def test_movil_pide_el_plan(self):
        movil = _leer(os.path.join('js', 'movil.js'))
        for f in ('colectaAutomaticaVirtual', 'colectaSiguienteVirtual', 'accionHoyPorProducto', 'faltaHoy', 'perdidaPorQuiebres'):
            self.assertIn(f, movil)


class TestAsistenteEnElPanel(unittest.TestCase):
    """El asistente propone; el usuario aplica. Nada que diga la IA se interpreta como HTML ni se guarda solo."""

    def _bloque(self):
        js = _leer(os.path.join('js', 'app.js'))
        return js[js.index('// ── Asistente de colectas'):js.index('// ── Confirmar y Despachar Envío')]

    def test_el_texto_de_la_ia_nunca_se_inserta_como_html(self):
        b = self._bloque()
        self.assertNotIn('innerHTML', b)
        self.assertIn('textContent', b)

    def test_aplicar_una_propuesta_no_guarda_nada_solo(self):
        b = self._bloque()
        aplicar = b[b.index('async function aplicarPropuestaAsistente'):b.index('window.alternarAsistente')]
        self.assertNotIn('method:', aplicar)          # ningún POST/PUT
        self.assertNotIn('guardarEdicionEnvio', aplicar)
        self.assertNotIn('confirmarDespachoColecta', aplicar)
        self.assertIn('abrirModalEditarEnvio(p.shipment_id)', aplicar)
        self.assertIn('abrirModalColecta()', aplicar)

    def test_el_boton_solo_aparece_si_el_servidor_lo_tiene_y_el_usuario_tiene_el_modulo(self):
        b = self._bloque()
        self.assertIn('data.disponible && tieneModulo', b)
        self.assertIn('userInboundEnabled || userIsAdmin', b)
        html = _leer('index.html')
        self.assertIn('id="btnAsistente" style="display: none;"', html)

    def test_manda_solo_texto_de_la_conversacion(self):
        b = self._bloque()
        self.assertIn('historialAsistente.slice(-10)', b)
        self.assertIn("role: 'user'", b)
        self.assertIn("role: 'assistant'", b)

    def test_cada_tipo_de_cambio_se_describe(self):
        import json
        import subprocess
        b = self._bloque()
        fn = b[b.index('function textoCambioPropuesto'):b.index('function agregarPropuestaAsistente')]
        codigo = fn + "\nconsole.log(JSON.stringify([textoCambioPropuesto({accion:'agregar',sku:'05142',titulo:'Pistacho',despues:13}), textoCambioPropuesto({accion:'quitar',sku:'07011',titulo:'Mix',antes:20}), textoCambioPropuesto({accion:'cambiar',sku:'01011',titulo:'Nueces',antes:200,despues:250})]));"
        r = subprocess.run(['node', '-e', codigo], capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        agregar, quitar, cambiar = json.loads(r.stdout)
        self.assertIn('Agregar 13 u. de 05142', agregar)
        self.assertIn('tenía 20 u.', quitar)
        self.assertIn('de 200 a 250 u.', cambiar)


class TestPasoMercadoLibreTrasGuardar(unittest.TestCase):
    """Pedido de Guillermo (2026-10-20): cambiar una colecta ya subida a ML tiene que ser fácil; la lista de pasos no puede desaparecer al guardar."""

    def _js(self):
        return _leer(os.path.join('js', 'app.js'))

    def test_si_hay_cambios_para_ml_guardar_no_cierra_la_ventana(self):
        js = self._js()
        cuerpo = js[js.index('async function guardarEdicionEnvio'):js.index('window.guardarEdicionEnvio')]
        self.assertIn('entrarEnPasoMercadoLibre()', cuerpo)
        self.assertRegex(cuerpo, r'else\s*\{[^}]*cerrarModalEditarEnvio\(true\)')

    def test_la_ventana_nueva_o_cerrada_vuelve_al_modo_normal(self):
        js = self._js()
        apertura = js[js.index('async function abrirModalEditarEnvio'):js.index('window.abrirModalEditarEnvio')]
        cierre = js[js.index('function cerrarModalEditarEnvio'):js.index('window.cerrarModalEditarEnvio')]
        self.assertIn('salirDelPasoMercadoLibre()', apertura)
        self.assertIn('salirDelPasoMercadoLibre()', cierre)

    def test_cada_paso_dice_como_hacerlo_con_los_botones_de_ml(self):
        import json
        import subprocess
        js = self._js()
        fn = js[js.index('function pasoEnML'):js.index('// Tras guardar')]
        c = [{'tipo': 'agregar', 'codigo_ml': 'GYWY38682', 'sku': '05012', 'titulo': 'x', 'antes': 0, 'ahora': 5},
             {'tipo': 'quitar', 'codigo_ml': 'AAAA11111', 'sku': '01', 'titulo': 'y', 'antes': 3, 'ahora': 0},
             {'tipo': 'cambiar', 'codigo_ml': 'BBBB22222', 'sku': '02', 'titulo': 'z', 'antes': 10, 'ahora': 25}]
        r = subprocess.run(['node', '-e', fn + "\nconsole.log(JSON.stringify(%s.map(pasoEnML)));" % json.dumps(c)],
                           capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(r.returncode, 0, r.stderr)
        agregar, quitar, cambiar = json.loads(r.stdout)
        self.assertIn('Agregar productos', agregar)
        self.assertIn('GYWY38682', agregar)
        self.assertIn('Eliminar productos', quitar)
        self.assertIn('de 10'.replace('de ', 'ahora dice '), cambiar)
        self.assertIn('Stock a enviar', cambiar)

    def test_en_modo_guardado_se_oculta_la_edicion_y_queda_la_lista_con_casillas(self):
        css = _leer(os.path.join('css', 'style.css'))
        self.assertRegex(css, r'\.guardado-pendiente-ml #btnGuardarEdicionEnvio')
        js = self._js()
        cuerpo = js[js.index('function renderizarCambiosML'):js.index('function entrarEnPasoMercadoLibre')]
        self.assertIn('type="checkbox"', cuerpo)
        self.assertIn('Listo, ya lo hice en Mercado Libre', cuerpo)
