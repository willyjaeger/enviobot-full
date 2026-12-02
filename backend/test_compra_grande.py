"""Una compra grande aislada no marca el ritmo del producto (2026-12-02, Quinoa blanca)."""
import unittest
from datetime import date, timedelta

import demanda


class TestCompraGrande(unittest.TestCase):
    hoy = date(2026, 12, 3)

    def serie(self, ventas):
        return {self.hoy - timedelta(days=d): u for d, u in ventas.items()}

    def test_producto_lento_con_una_compra_de_cinco(self):
        e = demanda.estimar(self.serie({40: 1, 30: 1, 1: 5}), self.hoy)
        self.assertEqual(e["compras_grandes"], 1)
        self.assertLess(e["protegido"], 0.35)

    def test_sin_la_correccion_seria_mucho_mas_alto(self):
        e = demanda.estimar(self.serie({40: 1, 30: 1, 1: 2}), self.hoy)
        self.assertEqual(e["compras_grandes"], 0)

    def test_producto_que_vende_parejo_no_se_toca(self):
        e = demanda.estimar(self.serie({d: 5 for d in range(1, 41)}), self.hoy)
        self.assertEqual(e["compras_grandes"], 0)
        self.assertAlmostEqual(e["base"], 5.0, places=1)


if __name__ == '__main__':
    unittest.main()
