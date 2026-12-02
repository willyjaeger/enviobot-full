"""El PDF más nuevo de una colecta es el que vale (2026-12-02)."""
import unittest
from datetime import datetime

import fecha_pdf as f


class TestFechaPdf(unittest.TestCase):
    def test_sin_datos_en_el_pdf_usa_la_fecha_del_archivo(self):
        # 2026-12-01 13:30 UTC, en milisegundos
        ms = int(datetime(2026, 12, 1, 13, 30).replace(tzinfo=__import__('datetime').timezone.utc).timestamp() * 1000)
        self.assertEqual(f.fecha_del_pdf(b'no es un pdf', ms), datetime(2026, 12, 1, 13, 30))

    def test_sin_ninguna_fecha_devuelve_none(self):
        self.assertIsNone(f.fecha_del_pdf(b'no es un pdf', None))
        self.assertIsNone(f.fecha_del_pdf(b'no es un pdf', 'basura'))
        self.assertIsNone(f.fecha_del_pdf(b'no es un pdf', 0))

    def test_uno_mas_viejo_se_frena(self):
        self.assertTrue(f.es_mas_viejo(datetime(2026, 12, 1, 10, 0), datetime(2026, 12, 1, 12, 0)))

    def test_uno_mas_nuevo_o_igual_se_aplica(self):
        self.assertFalse(f.es_mas_viejo(datetime(2026, 12, 1, 14, 0), datetime(2026, 12, 1, 12, 0)))
        self.assertFalse(f.es_mas_viejo(datetime(2026, 12, 1, 12, 0), datetime(2026, 12, 1, 12, 0)))

    def test_casi_la_misma_hora_no_cuenta_como_mas_viejo(self):
        self.assertFalse(f.es_mas_viejo(datetime(2026, 12, 1, 11, 59), datetime(2026, 12, 1, 12, 0)))

    def test_sin_una_de_las_fechas_no_se_frena(self):
        self.assertFalse(f.es_mas_viejo(None, datetime(2026, 12, 1, 12, 0)))
        self.assertFalse(f.es_mas_viejo(datetime(2026, 12, 1, 12, 0), None))

    def test_se_muestra_en_hora_argentina(self):
        self.assertEqual(f.en_hora_argentina(datetime(2026, 12, 1, 13, 30)), '01/12 a las 10:30')


if __name__ == '__main__':
    unittest.main()
