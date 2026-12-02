// =====================================================================
// app.js - Lógica del Panel de Control de EnvioBot Full
// Monitoreo multi-depósito, cálculo de quiebre, alarmas y colecta agrupada
// =====================================================================

const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:5001/api' : '/api';

// Escapa datos de afuera (nombres, títulos, SKU) antes de pintarlos con innerHTML.
function escapeHtml(valor) {
    return String(valor == null ? '' : valor)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Íconos de contorno (criterio común: viewBox 24, trazo ~1.7, color heredado, nunca emojis).
// Como son HTML, hay que usarlos con innerHTML y escapar con escapeHtml() todo dato de afuera.
const ICONOS_SVG = {
    alerta: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    campana: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M4 4L2.5 5.5M20 4l1.5 1.5"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    paquete: '<line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    candado: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    llama: '<path d="M12 12c2-2.96 0-7-1-8 0 3.038-1.773 4.741-3 6-1.226 1.26-2 3.24-2 5a6 6 0 1 0 12 0c0-1.532-1.056-3.94-2-5-1.786 3-2.791 3-4 2z"/>',
    reloj: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    bombilla: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
    radar: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    capas: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
    excel: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 12l5 6"/><path d="M14 12l-5 6"/>',
    camion: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>'
};

function iconoSvg(nombre, tam = 14) {
    return `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;" aria-hidden="true">${ICONOS_SVG[nombre] || ''}</svg>`;
}

// Sistema de Notificaciones Toast no bloqueantes (reemplaza alertas emergentes invasivas)
// Logo de EnvioBot Full para los avisos
const LOGO_AVISO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f5a623" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M 13.21 2.97 L 19.71 6.59 A 2.50 2.50 0 0 1 21.00 8.77 L 21.00 15.23 A 2.50 2.50 0 0 1 19.71 17.41 L 13.21 21.03 A 2.50 2.50 0 0 1 10.79 21.03 L 4.29 17.41 A 2.50 2.50 0 0 1 3.00 15.23 L 3.00 8.77 A 2.50 2.50 0 0 1 4.29 6.59 L 10.79 2.97 A 2.50 2.50 0 0 1 13.21 2.97 Z"/><polyline points="3.4 7.1 12 12 20.6 7.1"/><line x1="12" y1="21.1" x2="12" y2="12"/></svg>';

function contenedorAvisos() {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.style.cssText = 'position: fixed; bottom: 18px; right: 18px; max-width: calc(100vw - 36px); z-index: 999999; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; pointer-events: none;';
        document.body.appendChild(container);
    }
    return container;
}

// Aviso grande y legible, con el logo de EnvioBot Full. El color del borde dice si salió bien, mal o es un dato.
function showToast(message, type = 'info', duration = 2800) {
    const colores = { success: '#22c55e', error: '#ef4444', info: '#f5a623' };
    const borde = colores[type] || colores.info;
    const toast = document.createElement('div');
    toast.className = `toast-msg toast-${type}`;
    toast.style.cssText = `display: flex; align-items: center; gap: 10px; background: #0f172a; color: #f1f5f9; border: 1px solid ${borde}; border-left: 4px solid ${borde}; border-radius: 8px; padding: 9px 14px; font-size: 13px; font-weight: 600; line-height: 1.4; box-shadow: 0 8px 20px -6px rgba(0,0,0,0.6); pointer-events: auto; opacity: 0; transform: translateY(10px); transition: all 0.22s ease-out; max-width: 340px; white-space: pre-line;`;
    const logo = document.createElement('span');
    logo.style.cssText = 'flex: none; display: flex;';
    logo.innerHTML = LOGO_AVISO;
    const texto = document.createElement('span');
    texto.textContent = message;
    toast.appendChild(logo);
    toast.appendChild(texto);
    contenedorAvisos().appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => toast.remove(), 250);
    }, Math.max(duration, 3000));
}

// Ningún cartel del navegador: los alert() salen como aviso que se cierra solo.
window.alert = function (mensaje) {
    const texto = String(mensaje == null ? '' : mensaje);
    showToast(texto, /^(error|no se pudo|no pudimos)/i.test(texto) ? 'error' : 'info', Math.min(9000, 3500 + texto.length * 40));
};

// En vez de preguntar "¿seguro?" con un cartel: avisa qué va a pasar y deja unos segundos para tocar
// Deshacer. Devuelve una promesa: true si pasó el tiempo (hacer la acción), false si tocó Deshacer.
function confirmarConDeshacer(texto, segundos = 5) {
    return new Promise(resolve => {
        const toast = document.createElement('div');
        toast.style.cssText = 'display: flex; align-items: center; gap: 10px; background: #0f172a; color: #f1f5f9; border: 1px solid #f5a623; border-left: 4px solid #f5a623; border-radius: 8px; padding: 9px 14px; font-size: 13px; font-weight: 600; line-height: 1.4; box-shadow: 0 8px 20px -6px rgba(0,0,0,0.6); pointer-events: auto; max-width: 380px;';
        const logo = document.createElement('span');
        logo.style.cssText = 'flex: none; display: flex;';
        logo.innerHTML = LOGO_AVISO;
        const msg = document.createElement('span');
        msg.textContent = texto;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Deshacer';
        btn.style.cssText = 'flex: none; background: #f5a623; color: #111; border: 0; border-radius: 6px; padding: 5px 12px; font-weight: 700; font-size: 12px; cursor: pointer; white-space: nowrap;';
        toast.appendChild(logo);
        toast.appendChild(msg);
        toast.appendChild(btn);
        contenedorAvisos().appendChild(toast);
        const cerrar = () => toast.remove();
        const timer = setTimeout(() => { cerrar(); resolve(true); }, segundos * 1000);
        btn.onclick = () => { clearTimeout(timer); cerrar(); resolve(false); };
    });
}

// Configuración de Depósitos disponibles
const WAREHOUSES = {
    meli_full: { id: "meli_full", name: "Mercado Envíos Full (Villa Celina)", city: "Villa Celina", defaultTransit: 5, defaultTarget: 30 }
};

let currentWarehouse = 'meli_full';
let currentUser = null;
let currentAccount = 'all';
let currentPlanInfo = null;
let currentAuthTab = 'login';
let currentLogisticEvents = [];
let currentNextLogisticEvent = null;
let activeColectaMultiplier = 1.0;
let activeColectaEventName = '';

// Dataset demo interactivo (funciona aún sin backend)
const BASE_ITEMS_CATALOG = [
    {
        id: 1,
        item_id: "MLA1428901234",
        sku: "AUR-BT-PRO-BLK",
        title: "Auriculares Inalámbricos Bluetooth 5.3 Cancelación Ruido",
        thumbnail: "https://http2.mlstatic.com/D_Q_NP_2X_841443-MLA74805728863_032024-T.webp",
        permalink: "https://mercadolibre.com.ar",
        depots: {
            meli_full: { stock: 34,  transit_days: 5, target_days: 30, buffer: 2, vpd: 7.5 }
        }
    },
    {
        id: 2,
        item_id: "MLA1398823121",
        sku: "TERMO-STN-1L-GRN",
        title: "Termo De Acero Inoxidable 1 Litro Con Manija Térmico",
        thumbnail: "https://http2.mlstatic.com/D_Q_NP_2X_723145-MLA71542109821_092023-T.webp",
        permalink: "https://mercadolibre.com.ar",
        depots: {
            meli_full: { stock: 68,  transit_days: 5, target_days: 30, buffer: 2, vpd: 6.7 }
        }
    },
    {
        id: 3,
        item_id: "MLA1445129844",
        sku: "FND-IPH-15P-TRN",
        title: "Funda Protectora Transparente Antigolpe Reforzada",
        thumbnail: "https://http2.mlstatic.com/D_Q_NP_2X_910243-MLA72899451022_112023-T.webp",
        permalink: "https://mercadolibre.com.ar",
        depots: {
            meli_full: { stock: 280, transit_days: 4, target_days: 30, buffer: 2, vpd: 9.6 }
        }
    },
    {
        id: 4,
        item_id: "MLA1311094321",
        sku: "SOP-CEL-MOTO-ALU",
        title: "Soporte Celular Para Moto Bici Aluminio Reforzado Espejo",
        thumbnail: "https://http2.mlstatic.com/D_Q_NP_2X_612984-MLA70198421390_072023-T.webp",
        permalink: "https://mercadolibre.com.ar",
        depots: {
            meli_full: { stock: 0,   transit_days: 6, target_days: 30, buffer: 2, vpd: 2.8 }
        }
    }
];

let itemsData = [];
window.setItemsData = (items) => { itemsData = items; };
let currentFilter = 'all';
let currentSearch = '';
let selectedItem = null;
let colectaSelectedItems = new Map(); // id -> units

function getToken() {
    return localStorage.getItem('enviobot_full_token') || localStorage.getItem('token') || '';
}


// ── Cambiar depósito activo ─────────────────────────────────────────
function cambiarDeposito(depotId) {
    currentWarehouse = depotId;
    const wh = WAREHOUSES[depotId] || WAREHOUSES.meli_full;
    
    // Actualizar textos en UI
    const destinoText = document.getElementById('colectaDestinoText');
    if (destinoText) destinoText.textContent = wh.name;

    const depotSingleLabel = document.getElementById('depotSingleLabelPill');
    if (depotSingleLabel) depotSingleLabel.textContent = wh.name;

    const transitText = document.getElementById('depotTransitDaysText');
    if (transitText) transitText.textContent = `${wh.defaultTransit || 5} días`;

    const targetText = document.getElementById('depotTargetDaysText');
    if (targetText) targetText.textContent = `${wh.defaultTarget || 30} días`;

    const sidebarDepot = document.getElementById('sidebarDepotName');
    if (sidebarDepot) sidebarDepot.textContent = wh.name;

    cargarDatos();
}

function poblarSelectoresDepositos() {
    const activeSelect = document.getElementById('activeWarehouseSelect');
    const depotSingleLabel = document.getElementById('depotSingleLabelPill');
    const recipSelect = document.getElementById('newRecipDepot');
    const whKeys = Object.keys(WAREHOUSES);

    if (activeSelect && depotSingleLabel) {
        if (whKeys.length <= 1) {
            activeSelect.style.display = 'none';
            depotSingleLabel.style.display = 'inline-block';
            depotSingleLabel.textContent = (WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full).name;
        } else {
            activeSelect.style.display = 'inline-block';
            depotSingleLabel.style.display = 'none';
            activeSelect.innerHTML = '';
            Object.values(WAREHOUSES).forEach(wh => {
                const opt = document.createElement('option');
                opt.value = wh.id;
                opt.textContent = wh.name;
                if (wh.id === currentWarehouse) opt.selected = true;
                activeSelect.appendChild(opt);
            });
        }
    }

    if (recipSelect) {
        recipSelect.innerHTML = '<option value="all">Todos los depósitos</option>';
        Object.values(WAREHOUSES).forEach(wh => {
            const opt = document.createElement('option');
            opt.value = wh.id;
            opt.textContent = `Solo ${wh.name}`;
            recipSelect.appendChild(opt);
        });
    }

    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const transitText = document.getElementById('depotTransitDaysText');
    if (transitText) transitText.textContent = `${wh.defaultTransit || 5} días`;
    const targetText = document.getElementById('depotTargetDaysText');
    if (targetText) targetText.textContent = `${wh.defaultTarget || 30} días`;
    const sidebarDepot = document.getElementById('sidebarDepotName');
    if (sidebarDepot) sidebarDepot.textContent = wh.name;
}

// ── Cargar inventario desde API o fallback a demo ──────────────────
async function cargarDatos() {
    const token = getToken();
    const tbody = document.getElementById('stockTableBody');
    if (!tbody) return;

    // Si no hay sesión o no hay MeLi, mostrar estado para conectar cuenta
    if (!token || !currentUser || !currentUser.ml_accounts || currentUser.ml_accounts.length === 0) {
        itemsData = [];
        tbody.innerHTML = `
            <tr>
                <td colspan="9" style="text-align: center; padding: 48px 20px; color: var(--text2);">
                    <div style="font-size: 15px; font-weight: 700; color: var(--text); margin-bottom: 8px;">Conectá tu cuenta de Mercado Libre</div>
                    <div style="font-size: 13px; max-width: 460px; margin: 0 auto 18px auto; line-height: 1.5;">Para consultar tu inventario real en depósito Full y calcular automáticamente tus días de stock y fechas de quiebre, vinculá tu cuenta de vendedor.</div>
                    <button onclick="iniciarConexionMeLi()" class="btn btn-meli" style="padding: 10px 22px; font-weight: 700; font-size: 13px; cursor: pointer;">Conectar Mercado Libre</button>
                </td>
            </tr>
        `;
        return;
    }

    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    tbody.innerHTML = `
        <tr>
            <td colspan="9" style="text-align: center; padding: 42px 20px; color: var(--text2);">
                <div style="margin-bottom: 8px;">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.6; animation: spin 1s linear infinite;">
                        <circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-dashoffset="12"></circle>
                    </svg>
                </div>
                <strong style="color: var(--text); font-size: 14px;">Consultando stock real en ${wh.name}...</strong><br>
                <span style="font-size: 12px;">Sincronizando inventario y ritmo de ventas con Mercado Libre.</span>
            </td>
        </tr>
    `;

    try {
        let url = `${API_BASE}/full/items?warehouse=${currentWarehouse}`;
        if (currentAccount && currentAccount !== 'all') {
            url += `&account_id=${currentAccount}`;
        }

        const res = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        if (res.status === 403 && data.subscription_required) {
            if (data.can_start_trial) {
                abrirModalActivarFull(currentUser);
            } else {
                abrirModalSuscripcionVencida(currentUser);
            }
            return;
        }

        if (data.ok) {
            if (data.plan_info) {
                actualizarBadgePlan(data.plan_info);
            }
            cargarMonitorEventosLogisticos();
            if (data.items && data.items.length > 0) {
                itemsData = data.items.map(it => adaptarItemDesdeBackend(it));
                mostrarUltimaSincronizacion(data.ultima_sincronizacion);
                proximaColecta = data.proxima_colecta || null;
                colectasData = data.colectas || [];
                colectasRecibidasData = data.colectas_recibidas || [];
                recalcularTodo();
                renderizarPanelColecta();
                return;
            } else {
                itemsData = [];
                tbody.innerHTML = `
                    <tr>
                        <td colspan="9" style="text-align: center; padding: 50px 20px; color: var(--text2);">
                            <div style="margin-bottom: 12px;">
                                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.6;">
                                    <path d="M13.21 2.97 L 19.71 6.59 A 2.50 2.50 0 0 1 21.00 8.77 L 21.00 15.23 A 2.50 2.50 0 0 1 19.71 17.41 L 13.21 21.03 A 2.50 2.50 0 0 1 10.79 21.03 L 4.29 17.41 A 2.50 2.50 0 0 1 3.00 15.23 L 3.00 8.77 A 2.50 2.50 0 0 1 4.29 6.59 L 10.79 2.97 A 2.50 2.50 0 0 1 13.21 2.97 Z"></path>
                                    <polyline points="3.4 7.1 12 12 20.6 7.1"></polyline>
                                    <line x1="12" y1="21.1" x2="12" y2="12"></line>
                                </svg>
                            </div>
                            <strong style="font-size: 15px; color: var(--text);">No se encontraron publicaciones activas en Mercado Envíos Full</strong>
                            <p style="font-size: 12.5px; margin-top: 8px; max-width: 520px; margin-left: auto; margin-right: auto; line-height: 1.5;">
                                Tu cuenta de Mercado Libre está vinculada correctamente. En cuanto tengas publicaciones con stock activo en el centro de Full o cargues tu primer envío, figurarán aquí automáticamente.
                            </p>
                            <button onclick="sincronizarAhora()" class="btn btn-secondary btn-sm" style="margin-top: 14px;">
                                Sincronizar Catálogo Ahora
                            </button>
                        </td>
                    </tr>
                `;
                actualizarDashboardSummary();
                return;
            }
        }
    } catch (err) {
        console.warn("Error cargando inventario real:", err);
        itemsData = [];
        tbody.innerHTML = `
            <tr>
                <td colspan="9" style="text-align: center; padding: 40px; color: var(--text2);">
                    <div style="margin-bottom: 8px;">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.6;">
                            <circle cx="12" cy="12" r="10"></circle>
                            <line x1="12" y1="8" x2="12" y2="12"></line>
                            <line x1="12" y1="16" x2="12.01" y2="16"></line>
                        </svg>
                    </div>
                    <strong style="color: var(--text);">No se pudo conectar con el servidor</strong><br>
                    <span style="font-size: 12px;">Verificá tu conexión o volvé a iniciar sesión.</span>
                </td>
            </tr>
        `;
        actualizarDashboardSummary();
    }
}

function adaptarItemDesdeBackend(raw) {
    return {
        id: raw.id,
        item_id: raw.item_id,
        variation_id: raw.variation_id || null,
        variation_name: raw.variation_name || null,
        inventory_id: raw.inventory_id || null,
        sku: raw.sku,
        title: raw.title,
        thumbnail: raw.thumbnail,
        permalink: raw.permalink,
        current_stock: raw.current_stock_full || 0,
        not_available_stock: raw.not_available_stock_full || 0,
        in_process_stock: raw.in_process_stock !== undefined ? raw.in_process_stock : (raw.not_available_stock_full || 0),
        in_preparation_stock: raw.in_preparation_stock || 0,
        in_transit_stock: raw.in_transit_stock || 0,
        total_incoming: raw.total_incoming || 0,
        covered_days_left: raw.covered_days_left !== undefined ? raw.covered_days_left : null,
        lead_time_days: raw.effective_lead_time !== undefined ? raw.effective_lead_time : 5, // TIEMPO PREPARACIÓN
        transit_delay_days: raw.effective_transit !== undefined ? raw.effective_transit : 2, // DEMORA FLETE
        buffer_days: raw.effective_buffer !== undefined ? raw.effective_buffer : 2,         // COLCHÓN SEGURIDAD
        target_stock_days: raw.target_coverage_days || 30,
        vpd: raw.vpd_weighted || 0,
        ritmo: raw.ritmo || null,
        ml_ritmo: raw.ml_ritmo || null,
        vpd_base: raw.vpd_base !== undefined ? raw.vpd_base : (raw.vpd_weighted || 0),
        channels: raw.channels || [],
        pausado: !!raw.pausado,
        pausa_por_quiebre: !!raw.pausa_por_quiebre,
        ventas_30d: raw.sales_last_30d || 0,
        canales_pausados: raw.canales_pausados || 0,
        account_nickname: raw.account_nickname || "",
        backend_status: raw.status || 'ok',
        units_per_box: raw.units_per_box || 0,
        dias_hasta_ingreso: raw.dias_hasta_ingreso !== undefined ? raw.dias_hasta_ingreso : null,
        stock_al_ingreso: raw.stock_al_ingreso !== undefined ? raw.stock_al_ingreso : null,
        cobertura_post_colecta: raw.cobertura_post_colecta !== undefined ? raw.cobertura_post_colecta : null,
        sugerido_al_ingreso: (raw.sugerido_al_ingreso === undefined || raw.sugerido_al_ingreso === null) ? null : raw.sugerido_al_ingreso,
        aviso_ajuste_units: raw.aviso_ajuste_units || null,
        exceso_colecta: raw.exceso_colecta || null,
        fecha_ingreso: raw.fecha_ingreso || null,
        prep_item_id: raw.prep_item_id || null,
        prep_status: raw.prep_status || null,
        dias_sin_stock_30d: raw.dias_sin_stock_30d || 0,
        precio: raw.price !== undefined && raw.price !== null ? Number(raw.price) : null,
        periodos_sin_stock: raw.periodos_sin_stock_30d || [],
        periodos_hist: Array.isArray(raw.periodos_sin_stock_hist) ? raw.periodos_sin_stock_hist : null,
        stock_registrado_desde: raw.stock_registrado_desde || null,
        sobrestock: !!raw.sobrestock,
        umbral_sobrestock: raw.umbral_sobrestock || null
    };
}

// ── Panel de colecta: cuenta regresiva + colecta en preparación + radar ─────────
let proximaColecta = null;
let colectasData = [];
let colectasRecibidasData = [];
let panelColectaTimer = null;

function textoCuentaRegresiva(limiteIso) {
    const ms = new Date(limiteIso).getTime() - Date.now();
    if (!(ms > 0)) return null;
    const minTotal = Math.floor(ms / 60000);
    const dias = Math.floor(minTotal / 1440);
    const horas = Math.floor((minTotal % 1440) / 60);
    const min = minTotal % 60;
    const partes = [];
    if (dias) partes.push(`${dias} ${dias === 1 ? 'día' : 'días'}`);
    if (horas || dias) partes.push(`${horas} ${horas === 1 ? 'hora' : 'horas'}`);
    if (!dias) partes.push(`${min} min`);
    return partes.join(' y ');
}

// "jueves 22/10 a las 09:40", siempre en hora de Buenos Aires.
function textoLimiteEdicion(limiteIso) {
    const partes = {};
    new Intl.DateTimeFormat('es-AR', {
        weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        hourCycle: 'h23', timeZone: 'America/Argentina/Buenos_Aires'
    }).formatToParts(new Date(limiteIso)).forEach(p => { partes[p.type] = p.value; });
    return `${partes.weekday} ${partes.day}/${partes.month} a las ${partes.hour}:${partes.minute}`;
}

// Banda de tolerancia para comparar lo que se mandó contra lo sugerido (compararConPropuesta); misma que proyeccion.TOLERANCIA_AVISO.
const TOLERANCIA_AVISO_AJUSTE = 0.8;

// Producto vivo del panel que corresponde a una fila de la colecta que se edita (por código ML, SKU o publicación).
function itemVivoEdicion(it) {
    return (itemsData || []).find(x =>
        (it.inventory_id && x.inventory_id === it.inventory_id) ||
        (it.sku && x.sku === it.sku) ||
        (it.item_id && x.item_id === it.item_id)) || null;
}

// Misma regla y mismos números que el Resumen (los del servidor, no una cuenta propia de esta ventana).
// Sugerido: a lo que esta colecta tenía guardado se le suma lo que el servidor dice que falta (`sugerido_al_ingreso`, que ya descuenta
// lo que viaja en colectas). Devuelve el total que conviene dejar, o null si lo cargado ya está bien o no hay dato.
function sugeridoEdicionServidor(it, vivo) {
    if (!vivo || typeof vivo.sugerido_al_ingreso !== 'number' || !(vivo.sugerido_al_ingreso > 0)) return null;
    const guardado = (typeof itemsOriginalesEdicion !== 'undefined' ? itemsOriginalesEdicion : [])
        .filter(o => (it.inventory_id && o.inventory_id === it.inventory_id) || (it.sku && o.sku === it.sku) || (it.item_id && o.item_id === it.item_id))
        .reduce((a, o) => a + (parseInt(o.units_to_send, 10) || 0), 0);
    const ideal = guardado + Math.round(vivo.sugerido_al_ingreso);
    return ideal > (it.units_to_send || 0) ? ideal : null;
}

function sugeridoEdicion(it) {
    const vivo = itemVivoEdicion(it);
    // La colecta abierta del plan: lo que falta lo dice el plan (lo demás va en la colecta siguiente).
    let colAb = null;
    try { colAb = colectaAbiertaVigente(); } catch (e) { colAb = null; }
    if (vivo && colAb && Number(colAb.id) === Number(shipmentEnEdicionId)) {
        const u = unidadesPlanHoy(vivo);
        if (u === null) return sugeridoEdicionServidor(it, vivo);
        if (!(u > 0)) return null;
        const base = (typeof itemsOriginalesEdicion !== 'undefined' ? itemsOriginalesEdicion : [])
            .filter(o => (it.inventory_id && o.inventory_id === it.inventory_id) || (it.sku && o.sku === it.sku) || (it.item_id && o.item_id === it.item_id))
            .reduce((a, o) => a + (parseInt(o.units_to_send, 10) || 0), 0);
        return base + u > (it.units_to_send || 0) ? base + u : null;
    }
    return sugeridoEdicionServidor(it, vivo);
}

// Lo contrario: sobra cuando el servidor marca exceso en la colecta (`exceso_colecta`, el mismo aviso "Con exceso de stock" del Resumen).
// Devuelve cuántas unidades dejar (0 = sacarlo), o null si no hay exceso o ya se bajó a lo recomendado.
function sugeridoQuitarEdicion(it) {
    const vivo = itemVivoEdicion(it);
    const exc = vivo && vivo.exceso_colecta;
    if (!exc || !(Number(exc.recomendado) >= 0)) return null;
    const recomendado = Math.round(Number(exc.recomendado));
    return (it.units_to_send || 0) > recomendado ? recomendado : null;
}

const ESTADOS_GALPON = [['to_buy', 'A comprar'], ['packing', 'Envasando'], ['boxed', 'Listo en caja']];

function selectorGalpon(it) {
    const opciones = ESTADOS_GALPON.map(([valor, nombre]) =>
        `<option value="${valor}"${it.prep_status === valor ? ' selected' : ''}>${nombre}</option>`).join('');
    return `<select class="filter-select pc-galpon" data-previo="${escapeHtml(it.prep_status)}" onchange="cambiarEstadoGalpon(${Number(it.prep_item_id)}, this)">${opciones}</select>`;
}

async function cambiarEstadoGalpon(prepItemId, selectEl) {
    const nuevo = selectEl.value;
    const previo = selectEl.getAttribute('data-previo');
    try {
        const res = await fetch(`${API_BASE}/full/inbound/items/${prepItemId}/prep`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ prep_status: nuevo })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'No se pudo guardar');
        selectEl.setAttribute('data-previo', nuevo);
        const it = itemsData.find(x => x.prep_item_id === prepItemId);
        if (it) it.prep_status = nuevo;
    } catch (err) {
        selectEl.value = previo;  // si falla, queda lo anterior
        showToast(err.message || 'No se pudo guardar el estado', 'error');
    }
}

// ── Ajustes de colecta (Configuración): umbral de exceso y hora límite ──────────
async function cargarAjustesColecta() {
    const aviso = document.getElementById('ajColectaAviso');
    if (!aviso) return;
    try {
        const res = await fetch(`${API_BASE}/full/ajustes-colecta`, { headers: { 'Authorization': `Bearer ${getToken()}` } });
        const data = await res.json();
        if (!data.ok) return;
        document.getElementById('ajSobrestockFactor').value = String(data.sobrestock_factor).replace('.', ',');
        document.getElementById('ajHoraLimite').value = data.hora_limite;
        const bloqueado = !data.editable;
        document.getElementById('ajSobrestockFactor').disabled = bloqueado;
        document.getElementById('ajHoraLimite').disabled = bloqueado;
        document.getElementById('btnGuardarAjColecta').disabled = bloqueado;
        aviso.textContent = bloqueado
            ? 'Estos ajustes se habilitan con la próxima actualización de la base. Mientras tanto rigen los valores que ves.'
            : 'Cómo se marca el exceso de stock y hasta qué hora se puede modificar una colecta.';
    } catch (err) {
        console.warn('No se pudieron cargar los ajustes de colecta:', err);
    }
}

async function guardarAjustesColecta() {
    try {
        const res = await fetch(`${API_BASE}/full/ajustes-colecta`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sobrestock_factor: document.getElementById('ajSobrestockFactor').value,
                hora_limite: document.getElementById('ajHoraLimite').value
            })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'No se pudo guardar');
        showToast('Ajustes de colecta guardados', 'success');
        cargarDatos();
    } catch (err) {
        showToast(err.message || 'No se pudo guardar', 'error');
    }
}

// "lunes 19/10" a partir de "2026-10-19" (sin depender de la zona horaria del navegador).
function nombreDiaColecta(iso) {
    if (!iso) return '';
    const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const dia = dias[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
    return `${dia} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

function formatearFechaCorta(iso) {
    if (!iso) return '-';
    const [a, m, d] = String(iso).slice(0, 10).split('-');
    return `${d}/${m}`;
}

function nombreItemPanel(it) {
    const variacion = it.variation_name ? ` (${escapeHtml(it.variation_name)})` : '';
    const nombre = `${escapeHtml(it.title)}${variacion}`;
    // tocar el nombre abre el gráfico de consumo del producto
    const conGrafico = it.id !== undefined && it.id !== null
        ? `<span class="pc-nombre-clic" onclick="abrirGraficoDeProducto(${Number(it.id)})" title="Tocá para ver el gráfico de consumo">${nombre}</span>` : nombre;
    return `${conGrafico}<span class="pc-sku">${it.sku ? escapeHtml(it.sku) : ''}</span>`;
}

// ── Panel de inicio: estado general, colecta, qué hacer hoy ─────────────────────────────
// Reparte los productos en grupos que el usuario entiende sin explicación:
//  - urgentes / conviene mandar pronto: faltan y todavía no están en ninguna colecta
//  - tienen de más: cobertura por encima del umbral de exceso
//  - tranquilos: todo lo demás (incluye lo que ya viaja en una colecta)
// UNA sola regla para "hay que mandar hoy": la del índice de quiebres (calcularIndiceQuiebres). Un producto es de hoy si, con lo que
// hay en Full y las colectas cargadas, se queda sin stock antes de que una colecta nueva pueda llegar. 'rojo' = además va a estar
// unos días sin stock; 'sumar' = hay que sumarlo a la colecta; 'ok' = no hace falta nada hoy (incluye los que tienen tiempo).
// Lo usan la dona de estado, la de la meta, la colecta automática, "Qué hacer hoy" y el filtro "Requieren colecta".
// Los productos sin ritmo de venta no están en el índice: para esos queda el estado de siempre.
function accionHoyPorProducto() {
    const mapa = {};
    try {
        const r = calcularIndiceQuiebres(itemsData, colectasEfectivas(), new Date(), demoraAcreditacionDias(), DIAS_INDICE_QUIEBRES, colectaAbiertaVigente());
        r.ok.concat(r.hay_tiempo).forEach(f => { mapa[f.it.id] = 'ok'; });
        r.evitables.forEach(f => { mapa[f.it.id] = 'sumar'; });
        r.inevitables.forEach(f => { mapa[f.it.id] = 'rojo'; });
        // El plan manda (2026-11-30): si el plan no pide sumar nada hoy, no es tarea de hoy. Si igual se queda sin stock antes de que pueda
        // entrar mercadería es 'espera' (aviso, no se arregla sumando); si no, está cubierto por el plan ('ok').
        const plan = planActual();
        if (plan.hoy) {
            r.evitables.concat(r.inevitables).forEach(f => {
                const u = unidadesPlanHoy(f.it);
                if (u === null || u > 0) return;
                mapa[f.it.id] = f.inevitable >= 0.5 ? 'espera' : 'ok';
            });
        }
    } catch (e) { /* sin datos de colectas: queda la regla de siempre */ }
    return mapa;
}

// ── El plan de colectas manda (pedido de Guillermo, 2026-11-30) ─────────────────────────────────────
// Cuánto sumar a la colecta abierta (o a la automática de hoy) lo dice el plan de dos colectas (colectaAutomaticaVirtual), con las fechas que
// elija el usuario: la de hoy lleva lo justo hasta que entra la siguiente y el resto va en la siguiente. "Qué hacer hoy", el botón Agregar y
// Editar envío leen este número; antes medían contra los días objetivo completos (sugerido_al_ingreso) y pedían "de más" lo que el plan
// ya mandaba en la siguiente. El servidor sigue siendo la base del plan.
let cachePlan = { t: 0 };
function olvidarPlan() { cachePlan = { t: 0 }; }
function planActual() {
    const ahora = Date.now();
    if (ahora - cachePlan.t > 1500) {
        let hoy = null, sig = null;
        try { hoy = colectaAutomaticaVirtual(); } catch (e) { hoy = null; }
        try { sig = colectaSiguienteVirtual(); } catch (e) { sig = null; }
        const mapa = {}, mapaSig = {};
        (hoy ? hoy.filas : []).forEach(f => { mapa[f.it.id] = (mapa[f.it.id] || 0) + f.unidades; });
        (sig ? sig.filas : []).forEach(f => { mapaSig[f.it.id] = (mapaSig[f.it.id] || 0) + f.unidades; });
        cachePlan = { t: ahora, hoy: hoy, sig: sig, mapa: mapa, mapaSig: mapaSig };
    }
    return cachePlan;
}
// Sin ritmo de venta el producto no entra en el plan: ahí manda lo que dice el servidor (null = el plan no sabe).
function unidadesPlanHoy(it) {
    if (!(Number(it && it.vpd) > 0) || it.pausado) return null;
    return (planActual().mapa || {})[it.id] || 0;
}
function faltaHoy(it) {
    const u = unidadesPlanHoy(it);
    return u === null ? Math.max(0, Math.round(Number(it.sugerido_al_ingreso) || 0)) : u;
}
function unidadesPlanSiguiente(it) { return (planActual().mapaSig || {})[it.id] || 0; }

function requiereColectaHoy(it, mapa) {
    const a = (mapa || accionHoyPorProducto())[it.id];
    if (a) return a === 'sumar' || a === 'rojo';
    return it.status === 'warning' || it.status === 'critical' || it.status === 'out_of_stock';
}

function clasificarItemsPanel(items) {
    const g = { urgentes: [], pronto: [], deMas: [], tranquilos: [], enColecta: [], pausados: [], esperan: [] };
    const hoy = accionHoyPorProducto();
    items.forEach(it => {
        if (it.pausado) { g.pausados.push(it); return; }
        const cubierto = (it.total_incoming || 0) > 0;
        const a = hoy[it.id];
        if (a === 'rojo') g.urgentes.push(it);
        else if (a === 'sumar') g.pronto.push(it);
        else if (a === 'espera') g.esperan.push(it);
        else if (it.sobrestock) g.deMas.push(it);
        else if (a === 'ok') g.tranquilos.push(it);
        else if (!cubierto && (it.status === 'critical' || it.status === 'out_of_stock')) g.urgentes.push(it);
        else if (!cubierto && it.status === 'warning') g.pronto.push(it);
        else g.tranquilos.push(it);
        if ((it.in_preparation_stock || 0) > 0) g.enColecta.push(it);
    });
    return g;
}

function pluralizar(n, singular, plural) {
    return `${n} ${n === 1 ? singular : plural}`;
}

// Barra de días de cobertura: la escala llega al doble del objetivo y la raya blanca marca el objetivo.
function barraCobertura(dias, objetivo, clase) {
    const escala = Math.max(1, (objetivo || 30) * 2);
    const pct = Math.max(0, Math.min(100, ((dias || 0) / escala) * 100));
    return `<div class="pc-bar"><div class="pc-bar-fill ${clase}" style="width: ${pct.toFixed(1)}%"></div><div class="pc-bar-meta"></div></div>`;
}

// ── Colectas de cada producto (para el listado) ───────────────────────────────────
// Número que ve el usuario: el de Mercado Libre (#79759779); las que armó EnvioBot llevan su código.
function numeroColecta(c) {
    const cod = String(c && c.codigo || '');
    return /^ML-/.test(cod) ? '#' + cod.replace(/^ML-/, '') : cod;
}

// Colectas vigentes que llevan este producto, con las unidades de cada una.
function colectasDeItem(it) {
    const sku = normalizarSkuPanel(it && it.sku);
    if (!sku) return [];
    const salida = [];
    (colectasData || []).forEach(function (c) {
        const unidades = (c.productos || []).filter(p => normalizarSkuPanel(p.sku) === sku).reduce((a, p) => a + (Number(p.unidades) || 0), 0);
        if (unidades > 0) salida.push({ colecta: c, unidades: unidades });
    });
    return salida;
}

function htmlColectasDeItem(it) {
    return colectasDeItem(it).map(function (x) {
        return '<div class="lista-colecta" title="Colecta ' + escapeHtml(numeroColecta(x.colecta)) + ': retiro el ' + escapeHtml(formatearFechaCorta(x.colecta.fecha_retiro)) + '">' +
            '<b>' + escapeHtml(numeroColecta(x.colecta)) + '</b></div>';
    }).join('');
}

// Columna del medio: las unidades de cada colecta, una línea por colecta y alineada con su número.
function htmlPreparacionPorColecta(it) {
    return colectasDeItem(it).map(function (x) {
        return '<div class="lista-colecta" style="color: #64b5f6; font-weight: 600; font-size: 13px;">+' + escapeHtml(x.unidades) + ' en preparación</div>';
    }).join('');
}

// Un dato que se copia con un toque (SKU, código de Full). No abre el gráfico de la fila.
function copiarTexto(ev, el) {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    const texto = el.getAttribute('data-copiar') || '';
    const listo = function () { if (typeof showToast === 'function') showToast('Copiado: ' + texto, 'success', 1800); };
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).then(listo, function () {}); return; }
    } catch (e) { /* sin portapapeles: queda el texto para seleccionar */ }
    const t = document.createElement('textarea');
    t.value = texto;
    document.body.appendChild(t);
    t.select();
    try { document.execCommand('copy'); listo(); } catch (e) { /* nada */ }
    t.remove();
}

function datoCopiable(valor, negrita) {
    const v = escapeHtml(valor);
    return '<span class="copiable" data-copiar="' + v + '" onclick="copiarTexto(event, this)" title="Tocá para copiar">' + (negrita ? '<b>' + v + '</b>' : v) + '</span>';
}

// Para reconocer el producto en Mercado Libre: SKU y código de Full se copian; cada publicación es un link a Mercado Libre.
function identificacionItem(it) {
    const pubs = (it.channels && it.channels.length ? it.channels : (it.item_id ? [{ item_id: it.item_id, permalink: it.permalink }] : [])).map(function (ch) {
        const tipo = ch.is_catalog ? 'Catálogo' : (ch.type_label || (ch.listing_type === 'gold_pro' ? 'Premium' : (ch.listing_type ? 'Clásica' : '')));
        const pausada = (ch.status || 'active') !== 'active' ? ' (pausada)' : '';
        const url = /^https?:\/\//.test(ch.permalink || '') ? ch.permalink : 'https://articulo.mercadolibre.com.ar/' + encodeURIComponent(ch.item_id);
        return '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener" data-cuenta-ml="' + escapeHtml(it.account_nickname || '') + '" onclick="event.stopPropagation()" title="Abrir la publicación en Mercado Libre">' + escapeHtml(ch.item_id) + '</a>' +
            (tipo ? ' ' + escapeHtml(tipo) : '') + pausada;
    });
    return '<span>SKU ' + datoCopiable(it.sku || 'sin SKU', true) + '</span>' +
        (it.inventory_id ? '<span>Cód. Full ' + datoCopiable(it.inventory_id, true) + '</span>' : '') +
        (pubs.length ? '<span>' + pubs.join(' · ') + '</span>' : '');
}

// Días de stock con una venta por día realista: la ponderada de siempre, pero nunca menos que el promedio de los últimos 30 días.
// (La ponderada casi no cuenta lo vendido hace más de 15 días, y en productos de poca venta infla los días.)
const UMBRAL_EXCEDENTE_ML_DIAS = 60;

function vpdParaExcedente(it) {
    // Con el ritmo limpio (sin días sin stock, rebote ni picos) no se mezcla el promedio de 30 días, que arrastra ese rebote.
    if (it.ritmo && it.ritmo.fuente === 'limpio') return Number(it.vpd) || 0;
    return Math.max(Number(it.vpd) || 0, (Number(it.ventas_30d) || 0) / 30);
}

function diasStockReales(it) {
    const viaja = (it.in_process_stock || 0) + (it.in_transit_stock || 0) + (it.in_preparation_stock || 0);
    const total = (it.current_stock || 0) + viaja;
    const v = vpdParaExcedente(it);
    return v > 0 ? total / v : null;
}

// "Stock suficiente" a la derecha; el ícono de alerta va a su izquierda y aparece cuando el stock pasa los días que Mercado Libre
// recomienda (más allá podría cobrar almacenamiento). Es una estimación nuestra: hasta donde sé, ML no avisa esto por API.
function etiquetaStockSuficiente(it) {
    const dias = diasStockReales(it);
    const excede = dias === null || dias > UMBRAL_EXCEDENTE_ML_DIAS;
    const txt = dias === null ? 'Stock estimado: sin ventas en los últimos 30 días.' : 'Stock estimado para ' + Math.round(dias).toLocaleString('es-AR') + ' días.';
    const aviso = 'Atención: supera los ' + UMBRAL_EXCEDENTE_ML_DIAS + ' días de almacenamiento. Mercado Libre no lo informa explícitamente por API, pero podría generarte cargos por exceso de stock almacenado.';
    return '<span class="pc-stock-suf">' +
        '<span class="pc-alerta-exc"' + (excede ? ' title="' + escapeHtml(aviso) + '"' : ' aria-hidden="true"') + '>' + (excede ? iconoSvg('alerta', 14).replace('margin-right: 4px;', '') : '') + '</span>' +
        '<span title="' + escapeHtml(txt) + '">Stock suficiente</span></span>';
}

// De dónde sale el número de días: unidades hoy en Full, lo que viaja y cuánto se vende por día.
function cuentaDeDias(it) {
    const dec = function (n) { return (Math.round(n * 100) / 100).toLocaleString('es-AR'); };
    const viaja = (it.in_process_stock || 0) + (it.in_transit_stock || 0) + (it.in_preparation_stock || 0);
    const total = (it.current_stock || 0) + viaja;
    const v = vpdParaExcedente(it);
    return 'En Full ' + dec(it.current_stock || 0) + ' u.' + (viaja ? ' + ' + dec(viaja) + ' u. en camino' : '') +
        (it.not_available_stock ? ' (y ' + dec(it.not_available_stock) + ' u. no disponibles)' : '') +
        ' · vendés ' + dec(v) + ' u. por día' + (v > (it.vpd || 0) ? ' (promedio de 30 días)' : '') +
        (v > 0 ? ' → ' + dec(total) + ' ÷ ' + dec(v) + ' = ' + Math.round(total / v) + ' días' : '');
}

// Explica de dónde sale el ritmo de venta y entre qué valores se mueve, para decidir con más o menos cautela.
function explicacionRitmo(it) {
    const r = it.ritmo;
    if (!r || r.fuente !== 'limpio') return '';
    const dec = function (n) { return (Math.round(n * 10) / 10).toLocaleString('es-AR'); };
    const partes = ['Venta normal ' + dec(r.base) + ' u. por día (promedio de 28 días); para no quebrar se planifica con ' + dec(r.protegido) +
        ', que suma un margen por lo que varía la venta de este producto (puede llegar a ' + dec(r.alto) + ')'];
    if (r.ultimos7 !== null && r.ultimos7 !== undefined && Math.abs(r.ultimos7 - r.base) >= 0.5) partes.push('la última semana vendió ' + dec(r.ultimos7) + ' por día');
    const desc = r.descartados || {};
    if (desc.sin_stock) partes.push('no cuento ' + desc.sin_stock + ' días sin stock');
    if (r.vpd_anterior && Math.abs(r.vpd_anterior - r.protegido) >= 0.5) partes.push('el cálculo anterior daba ' + dec(r.vpd_anterior));
    if (r.quiebres >= 2) partes.push('se quedó sin stock ' + r.quiebres + ' veces en ' + r.dias_analizados + ' días');
    if (r.tendencia === 'baja') partes.push('la última semana vende bastante menos que antes');
    if (r.tendencia === 'suba') partes.push('la última semana vende bastante más que antes');
    if (r.dias_stock_min && r.dias_stock_max) {
        partes.push('el stock alcanza entre ' + Math.round(r.dias_stock_min) + ' y ' + Math.round(r.dias_stock_max) + ' días según cómo venda');
    }
    if (r.sugerido_bajo !== undefined && r.sugerido_alto !== undefined && r.sugerido_bajo !== r.sugerido_alto) {
        partes.push('para ' + it.target_stock_days + ' días mandarías entre ' + r.sugerido_bajo + ' y ' + r.sugerido_alto + ' u.');
    }
    if (r.confianza === 'media' || r.confianza === 'baja') partes.push('poca historia: tomalo con cautela');
    return partes.join(' · ');
}

// Cada fila muestra lo esencial (nombre, SKU, acción y barra); los códigos, publicaciones y la cuenta
// de días quedan escondidos tras la flechita de la fila. Se recuerda cuáles quedaron abiertas
// porque el panel se redibuja cada minuto.
const filasAbiertas = new Set();
function alternarDetalleFila(ev, id) {
    ev.stopPropagation();
    const fila = ev.currentTarget.closest('.pc-fila');
    if (!fila) return;
    const abierta = fila.classList.toggle('pc-fila-abierta');
    ev.currentTarget.setAttribute('aria-expanded', abierta ? 'true' : 'false');
    if (abierta) filasAbiertas.add(id); else filasAbiertas.delete(id);
}

function filaConBarra(it, opciones) {
    const id = Number(it.id);
    const abierta = filasAbiertas.has(id);
    const dias = Math.round(opciones.dias || 0);
    const corto = `${dias} de ${escapeHtml(it.target_stock_days)} días`;
    return `<div class="pc-fila pc-fila-clic${abierta ? ' pc-fila-abierta' : ''}" onclick="abrirGraficoDeProducto(${id})" title="Tocá para ver el gráfico">
        <div class="pc-fila-top">
            <span class="pc-fila-nombre"><button type="button" class="pc-fila-flecha" aria-expanded="${abierta ? 'true' : 'false'}" aria-label="Ver u ocultar el detalle" title="Ver u ocultar el detalle" onclick="alternarDetalleFila(event, ${id})"></button>${opciones.icono}${escapeHtml(it.title)}${it.variation_name ? ` (${escapeHtml(it.variation_name)})` : ''}<span class="pc-fila-sku">${escapeHtml(it.sku || 'sin SKU')}</span></span>
            <span class="${opciones.claseDerecha || 'pc-accion'}">${opciones.derecha}</span>
        </div>
        <div class="pc-bar-linea">${barraCobertura(opciones.dias, it.target_stock_days, opciones.claseBarra)}<span class="pc-bar-dias">${corto}</span></div>
        <div class="pc-fila-detalle">
            <div class="pc-fila-ident">${identificacionItem(it)}</div>
            <div class="pc-fila-nota">${opciones.nota}</div>
            <div class="pc-fila-nota pc-fila-cuenta">${escapeHtml(cuentaDeDias(it))}</div>
            ${explicacionRitmo(it) ? `<div class="pc-fila-nota pc-fila-cuenta">${escapeHtml(explicacionRitmo(it))}</div>` : ''}
        </div>
    </div>`;
}

// Secciones del panel que se pueden plegar: la información no se quita, solo se esconde.
// Cada una recuerda cómo la dejaste (el panel se redibuja cada minuto y no debe reabrirse solo).
const SECCIONES_CERRADAS_POR_DEFECTO = ['Artículos con stock suficiente', 'Productos de la colecta automática', 'Productos de la colecta siguiente'];
// Pedido de Guillermo (2026-11-01): la app siempre abre con todos los desplegables cerrados. Lo que abras vale mientras la
// página esté abierta (el panel se redibuja cada minuto y no debe cerrarse solo), pero no se recuerda entre visitas.
const seccionesAbiertasSesion = {};
function recordarSeccion(el) {
    seccionesAbiertasSesion[el.dataset.sec] = el.open;
}
function seccionPanel(titulo, contenidoHtml, cantidad, clase) {
    const abierta = !!seccionesAbiertasSesion[titulo];
const cuenta = cantidad ? `<span class="tab-panel-cont">${Number(cantidad)}</span>` : '';
    return `<details class="plegable pc-plegable${clase ? ' ' + clase : ''}" data-sec="${escapeHtml(titulo)}" ${abierta ? 'open' : ''} ontoggle="recordarSeccion(this)"><summary class="pc-block-title">${titulo}${cuenta}</summary><div class="pc-lista">${contenidoHtml}</div></details>`;
}

// Detalle al pasar el mouse por la barra de estado: qué productos son y cuántas unidades mandar.
let grupoBarraPanel = null;
const TITULOS_SEGMENTO = {
    urgentes: 'Urgentes: agregalos a la colecta',
    pronto: 'Conviene mandar pronto',
    deMas: 'Tienen de más: no mandes más por ahora',
    tranquilos: 'Tranquilos'
};

const EXPLICACION_SEGMENTO = {
    tranquilos: 'Tienen stock suficiente, o ya tienen una colecta en camino que los cubre: solo queda esperar que entre. Los días cuentan lo que hay en Full más lo que viaja en colectas.',
    urgentes: 'Se quedan sin stock antes de que les entre mercadería. Los números son las unidades a mandar.',
    pronto: 'Todavía hay stock, pero conviene sumarlos a la próxima colecta. Los números son las unidades a mandar.',
    deMas: 'Entre lo que hay en Full y lo que ya viaja en tus colectas, alcanza para mucho más que tu objetivo. Los días dicen cuánto te dura.'
};

function mostrarDetalleSegmento(ev, grupo) {
    if (!grupoBarraPanel) return;
    const barra = ev.currentTarget.parentElement;
    if (barra) barra.classList.add('pc-segmentos-activa');
    ev.currentTarget.classList.add('pc-seg-activo');
    let lista = (grupoBarraPanel[grupo] || []).slice();
    if (grupo === 'deMas') lista.sort((a, b) => (b.covered_days_left || 0) - (a.covered_days_left || 0));
    else if (grupo === 'tranquilos') lista.sort((a, b) => (a.covered_days_left || 0) - (b.covered_days_left || 0));
    else lista.sort((a, b) => (a.days_left || 0) - (b.days_left || 0));
    const max = 10;
    const filas = lista.slice(0, max).map(it => {
        const nombre = escapeHtml(it.title) + (it.variation_name ? ` (${escapeHtml(it.variation_name)})` : '');
        let dato = '';
        if (grupo === 'urgentes' || grupo === 'pronto') {
            const u = faltaHoy(it);
            dato = u > 0 ? `<b>${escapeHtml(u)} u.</b>` : (it.total_incoming > 0 ? 'Ya va en una colecta' : 'Revisar');
        } else if (grupo === 'deMas' || grupo === 'tranquilos') {
            const enCamino = Math.max(0, (it.total_incoming || 0));
            dato = `<b>${escapeHtml(Math.round(it.covered_days_left || 0))} días</b> <span class="pc-tip-sub">(${escapeHtml(it.current_stock || 0)} en Full + ${escapeHtml(enCamino)} en colectas)</span>`;
        } else if (it.current_stock !== undefined) {
            dato = `${escapeHtml(it.current_stock)} u. en Full`;
        }
        return `<div class="pc-tip-fila"><span class="pc-tip-nombre">${nombre}</span><span class="pc-tip-dato">${dato}</span></div>`;
    }).join('');
    const resto = lista.length > max ? `<div class="pc-tip-mas">Y ${lista.length - max} más</div>` : '';
    let tip = document.getElementById('pc-tip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'pc-tip';
        document.body.appendChild(tip);
    }
    const explicacion = EXPLICACION_SEGMENTO[grupo] ? `<div class="pc-tip-expl">${EXPLICACION_SEGMENTO[grupo]}</div>` : '';
    tip.innerHTML = `<div class="pc-tip-titulo">${TITULOS_SEGMENTO[grupo] || ''}</div>${explicacion}${filas}${resto}`;
    tip.style.display = 'block';
    moverDetalleSegmento(ev);
}

function moverDetalleSegmento(ev) {
    const tip = document.getElementById('pc-tip');
    if (!tip) return;
    const ancho = tip.offsetWidth, alto = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 18;
    if (x + ancho > window.innerWidth - 8) x = Math.max(8, ev.clientX - ancho - 14);
    if (y + alto > window.innerHeight - 8) y = Math.max(8, ev.clientY - alto - 14);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
}

function ocultarDetalleSegmento() {
    const tip = document.getElementById('pc-tip');
    if (tip) tip.style.display = 'none';
    document.querySelectorAll('.pc-segmentos-activa').forEach(e => e.classList.remove('pc-segmentos-activa'));
    document.querySelectorAll('.pc-seg-activo').forEach(e => e.classList.remove('pc-seg-activo'));
}

// Qué quiere decir cada color de la dona: aparece como tooltip de cada etiqueta, no escrito en pantalla.
const EXPLICACION_ESTADO = {
    ok: 'Tienen stock suficiente, o ya hay una colecta en camino que los cubre y solo falta esperar que entre.',
    warning: 'Hoy tienen stock, pero se les va a acabar y ninguna colecta los cubre.',
    critical: 'Están por quedarse sin stock (o ya no tienen) y no están en ninguna colecta.'
};

// ── Índice de quiebres (prueba) ────────────────────────────────────────────────
// Meta de EnvioBot: que ningún producto se quede sin stock. Mira las próximas 4 semanas con lo que hay hoy en Full y las colectas ya
// cargadas y separa lo que de verdad hay que hacer hoy de lo que todavía tiene tiempo. Es cuenta pura, sin inteligencia artificial.
//
// Cada producto cae en uno de estos grupos:
//  - ok: no se queda sin stock en el período
//  - hay_tiempo: se quedaría sin stock, pero una colecta que se arme después de la abierta todavía llega a tiempo (no hay apuro)
//  - evitables: hay que sumarlo a la colecta abierta (o armar una) para no quedarse sin stock
//  - inevitables: además va a estar unos días sin stock antes de que pueda entrar mercadería (también hay que sumarlo)
// La meta (cero) es que no queden productos en los dos últimos grupos.
const DIAS_INDICE_QUIEBRES = 28;
const DIAS_ENTRE_COLECTAS = 7;           // lo más seguido que se puede armar una colecta (semanal): piso del equilibrio
// Si hace falta, se arma otra colecta a pocos días de la anterior (del 4/11 al 8/11, por ejemplo): la cadencia de 15 días es la meta,
// no un piso. Un producto va en la última colecta que todavía llega antes de que se quede sin stock, así no se inmoviliza de más.
const DIAS_MIN_ENTRE_COLECTAS = 4;
// Pedido de Guillermo (2026-11-11): nunca dos colectas pegadas (una el 21/11 y otra el 22/11). Entre un retiro y el siguiente pasa al menos una semana;
// lo que tendría que salir en el medio viaja en la primera (entra unos días antes de lo justo, pero se evita un segundo flete).
const DIAS_SEPARACION_COLECTAS = 7;

// Primer día en que podría entrar mercadería nueva si se pide hoy: lo más rápido entre armar una colecta nueva (preparar + flete +
// demora de ML) y el ingreso de la colecta abierta.
function primerDiaPosibleDeIngreso(it, hoy, demora, colAbierta) {
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    let dia = (Number(it.lead_time_days) || 0) + (Number(it.transit_delay_days) || 0) + (demora || 0);
    if (colAbierta && colAbierta.fecha_ingreso) {
        const dCol = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(colAbierta.fecha_ingreso))) + (demora || 0);
        dia = Math.min(dia, dCol);
    }
    return dia;
}

// Una sola regla para "cuánto falta": la del servidor (proyeccion.sugerido_al_ingreso), que cuenta lo que ya viaja en las colectas
// y apunta a los días de stock objetivo desde que entra la mercadería. Si dice 0, lo cargado cubre este producto; lo que se venda más
// adelante le toca a la colecta siguiente, no se suma a esta. (Si el servidor no manda el dato, queda el cálculo de siempre.)
function colectaYaCubreObjetivo(it) {
    const sug = it && it.sugerido_al_ingreso;
    return typeof sug === 'number' && sug <= 0;
}

function calcularIndiceQuiebres(items, colectas, hoy, demora, horizonte, colAbierta) {
    horizonte = horizonte || DIAS_INDICE_QUIEBRES;
    const salida = { ok: [], hay_tiempo: [], evitables: [], inevitables: [], demanda: 0, perdida: 0, perdidaInevitable: 0, perdidaEvitable: 0 };
    (items || []).forEach(function (it) {
        if (it.pausado) return;
        const proy = proyeccionProducto(it, colectas, hoy, demora);
        if (!proy) return;                                   // sin ventas: no hay nada que perder
        const limite = primerDiaPosibleDeIngreso(it, hoy, demora, colAbierta);
        // Si hay colecta abierta, lo que se sume entra con ella; la siguiente se puede armar pocos días después (DIAS_MIN_ENTRE_COLECTAS). Sin colecta
        // abierta, hay que armar una (entra recién en `limite`) y la siguiente también puede ir a pocos días.
        const entraSiguiente = limite + DIAS_MIN_ENTRE_COLECTAS;
        let perdida = 0, inevitable = 0, primerQuiebre = null;
        for (let t = 0; t <= horizonte; t++) {
            const falta = Math.max(0, proy.vpd - proy.puntos[t].stock);
            if (falta > 0.0001) {
                perdida += falta;
                if (t < limite) inevitable += falta;
                if (primerQuiebre === null) primerQuiebre = t;
            }
        }
        const evitable = colectaYaCubreObjetivo(it) ? 0 : perdida - inevitable;   // lo que cubre la colecta cargada no se vuelve a pedir
        const demanda = proy.vpd * (horizonte + 1);
        const fila = { it: it, proy: proy, perdida: perdida, inevitable: inevitable, evitable: evitable, demanda: demanda,
                       primerQuiebre: primerQuiebre, limite: limite, entraSiguiente: entraSiguiente };
        salida.demanda += demanda;
        if (perdida < 0.5) { salida.ok.push(fila); return; }
        const llegadas = proy.llegadas.slice().sort((a, b) => a.dia - b.dia);
        if (!llegadas.length) fila.tipo = 'sin_colecta';
        else if (primerQuiebre < llegadas[0].dia) fila.tipo = 'llega_tarde';
        else fila.tipo = 'alcanza_poco';
        if (inevitable < 0.5 && primerQuiebre >= entraSiguiente) {
            fila.fechaLimite = primerQuiebre - limite;           // días desde hoy: hasta ahí se puede esperar para armar la colecta
            salida.hay_tiempo.push(fila);
            return;
        }
        // Ya está resuelto: lo que viene en colectas cubre todo lo que se puede cubrir. Si igual queda unos días sin stock antes de que
        // entre, eso ya no se arregla agregando unidades: no pide acción hoy (se marca para poder decirlo).
        if (evitable < 0.5) {
            fila.tipo = 'resuelto';
            fila.quiebraIgual = true;
            salida.ok.push(fila);
            return;
        }
        salida.perdida += perdida;
        salida.perdidaInevitable += inevitable;
        salida.perdidaEvitable += evitable;
        (inevitable >= 0.5 ? salida.inevitables : salida.evitables).push(fila);
    });
    salida.hay_tiempo.sort((a, b) => a.fechaLimite - b.fechaLimite);
    ['evitables', 'inevitables'].forEach(k => salida[k].sort((a, b) => b.perdida - a.perdida));
    return salida;
}

// Unidades a mandar de un producto: las que lo dejan con sus días de stock objetivo al entrar la colecta (lo mismo que calcula el
// servidor), no la venta perdida de las 4 semanas de la meta, que mandaba de más (ej. 455 u. de nueces para un objetivo de 15 días).
function unidadesParaObjetivo(f) {
    const sug = Math.round(Number(f.it.sugerido_al_ingreso) || 0);
    if (sug > 0) return sug;
    const tope = Math.ceil((Number(f.proy && f.proy.vpd) || 0) * (Number(f.it.target_stock_days) || 0));
    return Math.max(1, tope > 0 ? Math.min(Math.ceil(f.evitable || 0), tope) : Math.ceil(f.evitable || 0));
}

function textoFilaQuiebre(fila, hoy, colAbierta) {
    const nf = n => Math.round(n).toLocaleString('es-AR');
    const cuando = fechaDeProyeccion(fila.primerQuiebre, hoy);
    const llegadas = fila.proy.llegadas.slice().sort((a, b) => a.dia - b.dia);
    const unidades = unidadesParaObjetivo(fila);
    let que;
    if (fila.tipo === 'llega_tarde') {
        const l = llegadas[0];
        que = `Se queda sin stock el ${cuando} y la colecta le entra recién el ${fechaDeProyeccion(l.dia, hoy)} (${l.dia - fila.primerQuiebre} días después).`;
    } else if (fila.tipo === 'alcanza_poco') {
        que = `Entra su colecta pero se queda sin stock igual el ${cuando}.`;
    } else {
        que = `No está en ninguna colecta y se queda sin stock el ${cuando}.`;
    }
    if (fila.hay_tiempo || fila.fechaLimite !== undefined) {
        const limite = fechaDeProyeccion(Math.max(0, fila.fechaLimite), hoy);
        return { que: que, hacer: `Hay tiempo: no hace falta hoy. Armá una colecta con unas ${nf(unidades)} u. antes del ${limite}.` };
    }
    const sumar = colAbierta ? `Sumá ${nf(unidades)} u. a la colecta ${numeroColecta(colAbierta)} (se puede editar hasta el ${textoLimiteEdicion(colAbierta.limite_edicion)}).`
                             : `No hay colecta abierta: armá una con unas ${nf(unidades)} u. de este producto.`;
    if (fila.inevitable >= 0.5) {
        return { que: que + ` Hasta el ${fechaDeProyeccion(fila.limite, hoy)} no puede entrar mercadería nueva: esas ${nf(fila.inevitable)} u. de venta ya no se salvan.`,
                 hacer: (fila.evitable >= 0.5 ? sumar + ' ' : '') + 'Para que no se repita, pedilo cuando le queden ' + nf(fila.proy.avance) + ' días de venta.' };
    }
    return { que: que, hacer: sumar };
}

let detalleIndiceQuiebres = '';
let grupoIndicePanel = null;

// Detalle al pasar el mouse por la dona de la meta: qué productos son y qué hacer con cada uno.
function mostrarDetalleIndice(ev, clave) {
    if (!grupoIndicePanel) return;
    const t = grupoIndicePanel.trozos.find(x => x.clave === clave);
    if (!t) return;
    const hoy = grupoIndicePanel.hoy;
    ev.currentTarget.classList.add('pc-seg-activo');
    if (ev.currentTarget.parentElement) ev.currentTarget.parentElement.classList.add('pc-segmentos-activa');
    const max = 15;
    const filas = t.lista.slice(0, max).map(f => {
        let dato = '';
        if (clave === 'sumar' || clave === 'rojo') dato = `<b>${escapeHtml(unidadesParaObjetivo(f))} u.</b> <span class="pc-tip-sub">(sin stock el ${escapeHtml(fechaDeProyeccion(f.primerQuiebre, hoy))})</span>`;
        else if (f.fechaLimite !== undefined) dato = `<span class="pc-tip-sub">armala antes del</span> <b>${escapeHtml(fechaDeProyeccion(Math.max(0, f.fechaLimite), hoy))}</b>`;
        else if (f.quiebraIgual) dato = '<span class="pc-tip-sub">ya está en colecta; igual queda unos días sin stock antes de que entre</span>';
        else dato = `<b>${escapeHtml(Math.round(f.it.covered_days_left || f.it.days_left || 0))} días</b>`;
        return `<div class="pc-tip-fila"><span class="pc-tip-nombre">${escapeHtml(f.it.title)}${f.it.variation_name ? ` (${escapeHtml(f.it.variation_name)})` : ''}</span><span class="pc-tip-dato">${dato}</span></div>`;
    }).join('');
    const resto = t.lista.length > max ? `<div class="pc-tip-mas">Y ${t.lista.length - max} más</div>` : '';
    let tip = document.getElementById('pc-tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'pc-tip'; document.body.appendChild(tip); }
    tip.innerHTML = `<div class="pc-tip-titulo">${escapeHtml(t.n + ' ' + t.texto)}</div>${filas}${resto}<div class="pc-tip-mas">Tocá para verlos</div>`;
    tip.style.display = 'block';
    moverDetalleSegmento(ev);
}

// Clic en la dona de la meta: lleva al detalle de ese grupo.
function irADetalleIndice(clave) {
    ocultarDetalleSegmento();
    if (clave === 'ok') { irAEstado('ok'); return; }
    if (clave === 'tiempo') { mostrarPestana('productos'); return; }
    // Lleva a la lista de productos de ese grupo (antes solo bajaba a la colecta automática y, si no estaba a la vista, no pasaba nada).
    const t = grupoIndicePanel && (grupoIndicePanel.trozos || []).find(x => x.clave === clave);
    if (t && t.lista && t.lista.length) { verProductosPorIds(t.lista.map(f => (f.it || f).id)); return; }
    const tarjeta = document.getElementById('colectaAutomaticaTarjeta');
    if (tarjeta) tarjeta.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Muestra en la lista de productos solo los indicados (lo que se toca en las donas del Resumen).
let idsFiltroGrupo = new Set();
function verProductosPorIds(ids) {
    idsFiltroGrupo = new Set((ids || []).map(String));
    mostrarPestana('productos');
    currentSearch = '';
    const buscador = document.getElementById('searchInput');
    if (buscador) buscador.value = '';
    currentFilter = 'grupo';
    actualizarCardsActivas(null);
    renderizarTabla();
    setTimeout(() => {
        const tarjeta = document.getElementById('cardStockPrincipal');
        if (tarjeta) tarjeta.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
}
function verProductosEsperan() {
    verProductosPorIds((grupoBarraPanel && grupoBarraPanel.esperan || []).map(it => it.id));
}
let ultimoIndiceQuiebres = null;

function tarjetaIndiceQuiebres() {
    detalleIndiceQuiebres = '';
    ultimoIndiceQuiebres = null;
    const hoy = new Date();
    const colAbierta = colectaAbiertaVigente();
    const r = calcularIndiceQuiebres(itemsData, colectasEfectivas(), hoy, demoraAcreditacionDias(), DIAS_INDICE_QUIEBRES, colAbierta);
    // Alineado al plan: lo que el plan no pide sumar hoy sale de "sumar"/"rojo" (accionHoyPorProducto).
    const mapaPlan = accionHoyPorProducto();
    const todos = r.evitables.concat(r.inevitables);
    const esperan = todos.filter(f => mapaPlan[f.it.id] === 'espera');
    const yaCubiertos = todos.filter(f => mapaPlan[f.it.id] === 'ok');
    r.evitables = r.evitables.filter(f => mapaPlan[f.it.id] === 'sumar');
    r.inevitables = r.inevitables.filter(f => mapaPlan[f.it.id] === 'rojo');
    r.perdidaEvitable = r.evitables.concat(r.inevitables).reduce((a, f) => a + (f.evitable || 0), 0);
    r.perdidaInevitable = r.evitables.concat(r.inevitables).reduce((a, f) => a + (f.inevitable || 0), 0);
    r.hay_tiempo = r.hay_tiempo.concat(yaCubiertos);
    const nOk = r.ok.length, nTiempo = r.hay_tiempo.length, nSumar = r.evitables.length, nRojo = r.inevitables.length, nEspera = esperan.length;
    const conVentas = nOk + nTiempo + nSumar + nRojo + nEspera;
    if (!conVentas) return '';
    const accion = nSumar + nRojo;
    const pct = x => r.demanda > 0 ? (x / r.demanda) * 100 : 0;
    const txtPct = x => x === 0 ? '0 %' : (x < 1 ? 'menos de 1 %' : Math.round(x) + ' %');
    ultimoIndiceQuiebres = { productos: conVentas, ok: nOk + nTiempo, evitables: nSumar, inevitables: nRojo,
                             perdida_evitable_pct: Math.round(pct(r.perdidaEvitable) * 10) / 10, perdida_inevitable_pct: Math.round(pct(r.perdidaInevitable) * 10) / 10 };
    const trozos = [
        { clave: 'ok', n: nOk + nTiempo, color: '--good', texto: 'no hace falta hacer nada hoy', lista: r.ok.concat(r.hay_tiempo) },
        { clave: 'sumar', n: nSumar, color: '--warn', texto: colAbierta ? 'hay que sumarlos a la colecta abierta' : 'hay que armarles una colecta', lista: r.evitables },
        { clave: 'rojo', n: nRojo, color: '--danger', texto: 'van a estar unos días sin stock antes de que entre mercadería', lista: r.inevitables },
        { clave: 'espera', n: nEspera, color: '--info', texto: 'ya van en una colecta, pero estarán unos días sin stock antes de que entre', lista: esperan }
    ];
    grupoIndicePanel = { trozos: trozos, hoy: hoy };
    const R_ = 44, C = 2 * Math.PI * R_;
    const visibles = trozos.filter(t => t.n > 0);
    const hueco = visibles.length > 1 ? 3 : 0;
    let acum = 0;
    const arcos = visibles.map(t => {
        const largo = (t.n / conVentas) * C;
        const a = `<circle class="pc-seg pc-click" cx="60" cy="60" r="${R_}" fill="none" stroke="var(${t.color})" stroke-width="16" stroke-dasharray="${Math.max(largo - hueco, 0.5).toFixed(2)} ${(C - Math.max(largo - hueco, 0.5)).toFixed(2)}" stroke-dashoffset="${(-acum).toFixed(2)}" transform="rotate(-90 60 60)" onclick="irADetalleIndice('${t.clave}')" onmouseenter="mostrarDetalleIndice(event, '${t.clave}')" onmousemove="moverDetalleSegmento(event)" onmouseleave="ocultarDetalleSegmento()"></circle>`;
        acum += largo;
        return a;
    }).join('');
    const dona = `<svg class="pc-dona" width="128" height="128" viewBox="0 0 120 120" role="img" aria-label="${escapeHtml(trozos.map(t => t.n + ' ' + t.texto).join(', '))}">${arcos}<text x="60" y="60" text-anchor="middle" class="pc-dona-num">${accion}</text><text x="60" y="78" text-anchor="middle" class="pc-dona-txt">para hoy</text></svg>`;
    detalleIndiceQuiebres = '';   // el detalle por producto está en el detalle de la dona (mouse) y en la colecta automática
    let titulo, sub;
    const sinStockEn = d => fechaDeProyeccion(d, hoy);
    if (accion > 0) {
        titulo = colAbierta
            ? `Hoy tenés que sumar ${pluralizar(accion, 'producto', 'productos')} a la colecta ${numeroColecta(colAbierta)} (se puede editar hasta el ${textoLimiteEdicion(colAbierta.limite_edicion)})`
            : `Hoy tenés que armar una colecta con ${pluralizar(accion, 'producto', 'productos')}`;
        sub = `Venta que se perdería si no lo hacés: <b>${txtPct(pct(r.perdidaEvitable + r.perdidaInevitable))}</b> (unas ${Math.round(r.perdidaEvitable + r.perdidaInevitable).toLocaleString('es-AR')} unidades en 4 semanas).` +
            (nRojo ? ` ${pluralizar(nRojo, 'producto va', 'productos van')} a estar unos días sin stock antes de que pueda entrar mercadería.` : '') +
            (nTiempo ? `` : '');
    } else if (nEspera > 0) {
        titulo = 'Hoy no tenés que sumar nada: lo que falta ya va en las colectas del plan';
        sub = `${pluralizar(nEspera, 'producto ya va', 'productos ya van')} en una colecta, pero va${nEspera === 1 ? '' : 'n'} a estar unos días sin stock antes de que entre. Eso no se arregla sumando unidades.`;
    } else if (nTiempo > 0) {
        const primero = r.hay_tiempo.slice().sort((a, b) => (a.fechaLimite === undefined ? 999 : a.fechaLimite) - (b.fechaLimite === undefined ? 999 : b.fechaLimite))[0];
        titulo = 'Hoy no tenés nada urgente';
        sub = `${pluralizar(nTiempo, 'producto se quedaría', 'productos se quedarían')} sin stock más adelante, pero todavía tienen tiempo. ${primero.fechaLimite !== undefined ? `Primera fecha límite para armar colecta: <b>${escapeHtml(sinStockEn(Math.max(0, primero.fechaLimite)))}</b> (${escapeHtml(primero.it.title)}).` : 'Lo cubren las colectas del plan.'}`;
    } else {
        titulo = 'Meta cumplida: ningún producto se quedaría sin stock en las próximas 4 semanas';
        sub = 'Cuenta lo que hay hoy en Full y las colectas ya cargadas, con la venta por día de cada producto.';
    }
    return `<div class="pc-hero pc-indice ${nRojo ? 'pc-hero-urgente' : (nSumar ? 'pc-hero-pronto' : 'pc-hero-ok')}">
        <div class="pc-hero-top"><span class="pc-hero-icono">${iconoSvg(accion ? 'alerta' : 'escudo', 28).replace('margin-right: 4px;', '')}</span>
            <div><div class="pc-hero-titulo">${titulo}</div><div class="pc-hero-sub">${sub} (Prueba)</div></div></div>
        <div class="pc-meta-cero" title="Que ningún producto se quede sin stock: lo que hay que resolver hoy tiene que ser cero"><b>Meta: cero</b><span>Para resolver hoy: ${accion}</span></div>
        <div class="pc-hero-dona">${dona}
            <div class="pc-hero-detalle"><div class="pc-leyenda">${trozos.map(t => t.n > 0 ? `<span class="pc-leyenda-item pc-ayuda pc-click" tabindex="0" data-ayuda="Tocá para ver estos productos" onclick="irADetalleIndice('${t.clave}')"><span class="pc-ley-num" style="color: var(${t.color});">${t.n}</span> ${escapeHtml(t.texto)}</span>` : '').join('')}</div></div></div></div>`;
}

// Una vez por día guarda cómo estaba el índice (en el servidor), para ver con el tiempo si mejoramos. Si la tabla no existe todavía, no pasa nada.
function guardarIndiceDelDia() {
    if (!ultimoIndiceQuiebres || typeof getToken !== 'function') return;
    const token = getToken();
    if (!token) return;
    const hoyClave = claveDiaLocal(new Date());
    try { if (window.localStorage.getItem('enviobot_indice_guardado') === hoyClave) return; } catch (e) { /* sin almacenamiento: se manda igual */ }
    fetch(`${API_BASE}/full/indice-quiebres`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify(ultimoIndiceQuiebres) })
        .then(r => r.json()).then(function (d) {
            if (d && d.ok) { try { window.localStorage.setItem('enviobot_indice_guardado', hoyClave); } catch (e) { /* nada */ } }
        }).catch(function () { /* se reintenta en la próxima carga */ });
}

function tarjetaEstadoGeneral(g, total) {
    const accion = g.urgentes.length + g.pronto.length;
    let icono, clase, titulo, sub;
    if (g.urgentes.length > 0) {
        icono = iconoSvg('alerta', 28); clase = 'pc-hero-urgente';
        titulo = `Atención: ${pluralizar(g.urgentes.length, 'producto está', 'productos están')} por quedarse sin stock y todavía no ${g.urgentes.length === 1 ? 'está' : 'están'} en una colecta`;
        sub = 'Armá una colecta con ellos para no quebrar. Abajo te digo cuántas unidades mandar.';
    } else if (g.pronto.length === 0 && g.esperan.length > 0) {
        icono = iconoSvg('reloj', 28); clase = 'pc-hero-pronto';
        titulo = `Hoy no tenés que sumar nada: lo que falta ya va en las colectas del plan`;
        sub = `${pluralizar(g.esperan.length, 'producto ya va', 'productos ya van')} en una colecta, pero va${g.esperan.length === 1 ? '' : 'n'} a estar unos días sin stock antes de que entre. Eso no se arregla sumando unidades.`;
    } else if (g.pronto.length > 0) {
        icono = iconoSvg('reloj', 28); clase = 'pc-hero-pronto';
        titulo = `Vas bien: ${total - accion} de tus ${total} productos están cubiertos`;
        sub = `${pluralizar(g.pronto.length, 'producto conviene', 'productos convienen')} mandarlo en tu próxima colecta. Todavía hay tiempo.`;
    } else {
        icono = iconoSvg('escudo', 28); clase = 'pc-hero-ok';
        titulo = `Todo bajo control: tus ${total} productos tienen stock suficiente`;
        sub = g.enColecta.length > 0 ? 'Contando lo que ya viaja en tu colecta.' : 'No hace falta armar ninguna colecta por ahora.';
    }
    // Lo que tiene de más no es una novedad de la que haya que ocuparse: cuenta entre los tranquilos (su detalle queda más abajo).
    const tranquilosTodos = g.tranquilos.concat(g.deMas);
    grupoBarraPanel = Object.assign({}, g, { tranquilos: tranquilosTodos });
    // Dona: cada porción es un arco (círculo con trazo) con el mismo detalle al pasar el mouse y el mismo clic que tenía la barra.
    const R = 44, C = 2 * Math.PI * R;
    const trozos = [
        { n: tranquilosTodos.length, color: '--good', grupo: 'tranquilos', estado: 'ok' },
        { n: g.pronto.length, color: '--warn', grupo: 'pronto', estado: 'warning' },
        { n: g.urgentes.length, color: '--danger', grupo: 'urgentes', estado: 'critical' },
        { n: g.esperan.length, color: '--info', grupo: 'esperan', estado: 'critical' }
    ].filter(t => t.n > 0);
    const suma = trozos.reduce((acc, t) => acc + t.n, 0) || 1;
    const hueco = trozos.length > 1 ? 3 : 0;
    let acumulado = 0;
    const arcos = trozos.map(t => {
        const largo = (t.n / suma) * C;
        const arco = `<circle class="pc-seg pc-click" data-grupo="${t.grupo}" cx="60" cy="60" r="${R}" fill="none" stroke="var(${t.color})" stroke-width="16" stroke-dasharray="${Math.max(largo - hueco, 0.5).toFixed(2)} ${(C - Math.max(largo - hueco, 0.5)).toFixed(2)}" stroke-dashoffset="${(-acumulado).toFixed(2)}" transform="rotate(-90 60 60)" onclick="irAEstado('${t.estado}')" onmouseenter="mostrarDetalleSegmento(event, '${t.grupo}')" onmousemove="moverDetalleSegmento(event)" onmouseleave="ocultarDetalleSegmento()"></circle>`;
        acumulado += largo;
        return arco;
    }).join('');
    const dona = `<svg class="pc-dona" width="128" height="128" viewBox="0 0 120 120" role="img" aria-label="${escapeHtml(`${tranquilosTodos.length} tranquilos, ${g.pronto.length} conviene mandar pronto, ${g.urgentes.length} urgentes`)}">${arcos}<text x="60" y="60" text-anchor="middle" class="pc-dona-num">${escapeHtml(total)}</text><text x="60" y="78" text-anchor="middle" class="pc-dona-txt">${total === 1 ? 'producto' : 'productos'}</text></svg>`;
    const dato = (n, color, texto, estado) => n > 0
        ? `<span class="pc-leyenda-item pc-ayuda${estado ? ' pc-click' : ''}" tabindex="0" data-ayuda="${escapeHtml(estado === 'esperan' ? 'Tocá para ver estos productos' : (EXPLICACION_ESTADO[estado] || ''))}"${estado === 'esperan' ? ' onclick="verProductosEsperan()"' : (estado ? ` onclick="irAEstado('${estado}')"` : '')}><span class="pc-ley-num" style="color: var(${color});">${escapeHtml(n)}</span> ${escapeHtml(texto)}</span>` : '';
    return `<div class="pc-hero ${clase}">
        <div class="pc-hero-top"><span class="pc-hero-icono">${icono.replace('margin-right: 4px;', '')}</span>
            <div><div class="pc-hero-titulo">${titulo}</div><div class="pc-hero-sub">${sub}</div></div></div>
        <div class="pc-hero-dona">${dona}
            <div class="pc-hero-detalle">
                <div class="pc-leyenda">
                    ${dato(tranquilosTodos.length, '--good', 'tranquilos', 'ok')}
                    ${dato(g.pronto.length, '--warn', 'conviene mandar pronto', 'warning')}
                    ${dato(g.urgentes.length, '--danger', 'urgentes', 'critical')}
                    ${dato(g.esperan.length, '--info', 'ya en colecta, unos días sin stock antes de que entre', 'esperan')}
                </div>
            </div></div></div>`;
}

// Los cuatro pasos de una colecta. Una cargada desde Mercado Libre (código ML-...) ya está en el paso 2.
function pasosColecta(codigo, etapa) {
    const armadaEnMl = String(codigo || '').indexOf('ML-') === 0;
    const pasos = ['Propuesta', 'Armada en ML', 'Retirada', 'Recibida'];
    const porEtapa = { propuesta: 0, armada: 1, retirada: 2, recibida: 3 };
    const actual = porEtapa[etapa] !== undefined ? porEtapa[etapa] : (armadaEnMl ? 1 : 0);
    return '<ol class="pc-pasos">' + pasos.map(function (nombre, i) {
        const clase = i < actual ? 'pc-paso-hecho' : (i === actual ? 'pc-paso-actual' : '');
        return '<li class="' + clase + '">' + escapeHtml(nombre) + '</li>';
    }).join('') + '</ol>';
}

// Lo que se mandó en la colecta contra lo que EnvioBot sugiere para ese producto.
function compararConPropuesta(enviadas, sugerido) {
    if (sugerido === null || sugerido === undefined || isNaN(Number(sugerido))) return { estado: 'sinDato', texto: '' };
    const sug = Math.round(Number(sugerido));
    const env = Math.round(Number(enviadas) || 0);
    if (sug <= 0) return { estado: 'demas', texto: 'No hacía falta mandar' };
    const razon = env / sug;
    if (razon >= TOLERANCIA_AVISO_AJUSTE && razon <= 1.25) return { estado: 'ok', texto: 'Coincide con lo que sugerimos (' + sug + ')' };
    if (razon < TOLERANCIA_AVISO_AJUSTE) return { estado: 'corto', texto: 'Corto: sugerimos ' + sug };
    return { estado: 'demas', texto: 'De más: sugerimos ' + sug };
}

function buscarItemPorSku(sku) {
    const norm = function (v) { const s = String(v || '').trim().toUpperCase(); return s.replace(/^0+/, '') || s; };
    const buscado = norm(sku);
    if (!buscado) return null;
    return (typeof itemsData !== 'undefined' ? itemsData : []).find(function (it) { return norm(it.sku) === buscado; }) || null;
}

function tablaProductosColecta(enColecta) {
    const hayGalpon = enColecta.some(it => it.prep_item_id && it.prep_status);
    const filas = enColecta.map(it => {
        const celdaGalpon = hayGalpon ? `<td>${it.prep_item_id ? selectorGalpon(it) : ''}</td>` : '';
        const cob = it.cobertura_post_colecta;
        return `<tr>
            <td>${nombreItemPanel(it)}</td>
            <td class="pc-num">${escapeHtml(it.in_preparation_stock)} u.</td>
            ${celdaGalpon}
            <td class="pc-num">${formatearFechaCorta(it.fecha_ingreso)}</td>
            <td class="pc-num">${cob === null ? '-' : `${Math.round(cob)} días`}</td>
        </tr>`;
    }).join('');
    return `<table class="pc-table">
        <thead><tr><th>Producto</th><th class="pc-num">Unidades</th>${hayGalpon ? '<th>Galpón</th>' : ''}<th class="pc-num">Ingresa</th><th class="pc-num">Cubre al ingresar</th></tr></thead>
        <tbody>${filas}</tbody></table>`;
}

// ── Calendario de colectas: retiro, límite para modificar e ingreso a Full ─────────
const DIAS_CALENDARIO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES_CALENDARIO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function claveDiaLocal(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Cada colecta tiene su color (4 en rotación). El estado se lee en la tarjeta, no en el color: así ninguna resalta.
function claseColorColecta(c) {
    return 'pc-c' + (Math.abs(Number(c && c.id) || 0) % 4);
}

function numeroCorto(codigo) {
    const n = String(codigo || '').replace(/^ML-/, '').replace(/^COL-FULL-/, '');
    return n.length > 4 ? n.slice(-4) : n;
}

// Cada colecta aporta hasta tres marcas: el límite (día hábil anterior al retiro), el retiro y el ingreso a Full.
function eventosCalendario(colectas, auto) {
    const por = {};
    const poner = function (dia, tipo, c) {
        if (!dia) return;
        (por[dia] = por[dia] || []).push({ tipo: tipo, c: c });
    };
    if (auto) {      // la colecta automática (borrador): su retiro se puede arrastrar
        poner(auto.retiroISO, 'auto_retiro', auto);
        poner(auto.ingresoISO, 'auto_ingreso', auto);
    }
    (colectas || []).forEach(function (c) {
        if (c.estado === 'scheduled') poner(String(c.limite_edicion || '').slice(0, 10), 'limite', c);
        poner(c.fecha_retiro, 'retiro', c);
        poner(c.fecha_ingreso, c.etapa === 'recibida' ? 'recibida' : 'ingreso', c);
    });
    return por;
}

const ETIQUETAS_EVENTO = {
    limite: { icono: 'candado', texto: 'Límite', largo: 'Último momento para modificar la colecta' },
    retiro: { icono: 'camion', texto: 'Retiro', largo: 'Retiran la colecta' },
    ingreso: { icono: 'paquete', texto: 'Ingresa', largo: 'Entra a Full (fecha estimada)' },
    recibida: { icono: 'paquete', texto: 'Recibida', largo: 'Mercado Libre la recibió (fecha real)' }
};

// El retiro se mueve mientras la colecta no salió; el ingreso también cuando ya va en camino. Aunque Mercado Libre
// la haya cerrado: la agenda puede cambiar por ellos o por nosotros, y el ingreso es una estimación, no un dato.
function esArrastrable(ev) {
    const c = ev.c;
    if (ev.tipo === 'retiro') return c.estado === 'scheduled';
    if (ev.tipo === 'ingreso') return c.estado === 'scheduled' || c.estado === 'in_transit';
    return false;
}

// La colecta automática en el calendario: aviso de cuándo conviene retirar la próxima y, arrastrándola, probar otra fecha.
function marcaAutomatica(ev) {
    const v = ev.c;
    const retiro = ev.tipo === 'auto_retiro';
    const titulo = (retiro ? 'Retiro recomendado de la colecta automática' : 'Entra a Full (estimado) la colecta automática') +
        ' · ' + v.productos + ' ' + (v.productos === 1 ? 'producto' : 'productos') + ', ' + Math.round(v.unidades) + ' u.' + (retiro ? ' · arrastralo a otro día para probar otra fecha' : '');
    const arrastre = retiro ? ' draggable="true" ondragstart="arrastrarAutomatica(event)" ondragend="finArrastre()"' : '';
    return '<button type="button" class="pc-cal-ev pc-cal-auto' + (retiro ? ' pc-cal-mover' : '') + (v.movida ? ' pc-pendiente' : '') + '"' + arrastre +
        ' onclick="irAColectaAutomatica()" title="' + escapeHtml(titulo) + '">' +
        iconoSvg(retiro ? 'camion' : 'paquete', 12).replace('margin-right: 4px;', 'margin-right: 3px;') +
        '<span>' + (retiro ? 'Retiro automática' : 'Ingresa automática') + '</span></button>';
}

function irAColectaAutomatica() {
    const el = document.getElementById('colectaAutomaticaTarjeta') || document.getElementById('colectaSiguienteTarjeta');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function arrastrarAutomatica(ev) {
    ev.dataTransfer.setData('text/plain', 'automatica:0:retiro');
    colectaArrastrada = { auto: true, tipo: 'retiro' };
    ev.dataTransfer.effectAllowed = 'move';
}

function marcaCalendario(ev) {
    if (ev.tipo === 'auto_retiro' || ev.tipo === 'auto_ingreso') return marcaAutomatica(ev);
    const e = ETIQUETAS_EVENTO[ev.tipo];
    const c = ev.c;
    const arrastrable = esArrastrable(ev);
    const titulo = e.largo + ' · ' + (c.codigo || '') + (c.pendiente ? ' (cambio sin confirmar)' : '') + (arrastrable ? ' · arrastralo a otro día' : '');
    const arrastre = arrastrable
        ? ' draggable="true" ondragstart="arrastrarMarca(event, ' + Number(c.id) + ', \'' + ev.tipo + '\')" ondragend="finArrastre()"' : '';
    const clases = 'pc-cal-ev ' + claseColorColecta(c) + (arrastrable ? ' pc-cal-mover' : '') + (c.pendiente ? ' pc-pendiente' : '');
    return '<button type="button" class="' + clases + '"' + arrastre + ' onclick="clicEnMarca(' + Number(c.id) + ')" title="' + escapeHtml(titulo) + '">' +
        iconoSvg(e.icono, 12).replace('margin-right: 4px;', 'margin-right: 3px;') +
        '<span>' + escapeHtml(e.texto) + ' ' + escapeHtml(numeroCorto(c.codigo)) + '</span></button>';
}

function calendarioColectas(colectas, hoy) {
    hoy = hoy || new Date();
    let auto = null;
    try { auto = colectaSiguienteVirtual(); } catch (e) { auto = null; }
    const eventos = eventosCalendario(colectas, auto);
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7));  // lunes de esta semana
    const hoyClave = claveDiaLocal(hoy);
    let celdas = '';
    for (let i = 0; i < 42; i++) {
        const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
        const clave = claveDiaLocal(d);
        const clases = ['pc-cal-dia'];
        if (clave === hoyClave) clases.push('pc-cal-hoy');
        else if (clave < hoyClave) clases.push('pc-cal-pasado');
        const nombre = (d.getDate() === 1 || i === 0) ? d.getDate() + ' ' + MESES_CALENDARIO[d.getMonth()] : String(d.getDate());
        const recibe = clave >= hoyClave ? ' ondragover="permitirSoltar(event, \'' + clave + '\')" ondrop="soltarEnDia(event, \'' + clave + '\')"' : '';
        celdas += '<div class="' + clases.join(' ') + '"' + recibe + '><span class="pc-cal-n">' + escapeHtml(nombre) + '</span>' +
            (eventos[clave] || []).map(marcaCalendario).join('') + '</div>';
    }
    const cabecera = DIAS_CALENDARIO.map(function (n) { return '<div class="pc-cal-cab">' + n + '</div>'; }).join('');
    const leyenda = '<div class="pc-cal-leyenda">' +
        ['limite', 'retiro', 'ingreso'].concat((colectas || []).some(function (c) { return c.etapa === 'recibida'; }) ? ['recibida'] : []).map(function (t) {
            return '<span>' + iconoSvg(ETIQUETAS_EVENTO[t].icono, 13).replace('margin-right: 4px;', 'margin-right: 4px;') + escapeHtml(ETIQUETAS_EVENTO[t].largo) + '</span>';
        }).join('') + (auto ? '<span>' + iconoSvg('camion', 13).replace('margin-right: 4px;', 'margin-right: 4px;') + 'Colecta automática (borrador): cuándo retirar la próxima</span>' : '') +
        '<span class="pc-cal-ayuda">Arrastrá un retiro o un ingreso para proponer otra fecha.</span></div>';
    const cajaHtml = htmlCajaCambios();
    // La caja del cálculo va debajo del calendario: así no corre la grilla mientras se arrastra.
    return '<div class="pc-cal"><h3 class="pc-block-title">Calendario de colectas</h3>' +
        '<div class="pc-cal-grilla">' + cabecera + celdas + '</div>' + leyenda +
        '<div id="pc-cal-impacto" class="pc-imp" style="display:' + (cajaHtml ? 'block' : 'none') + '">' + cajaHtml + '</div></div>';
}

// ── Proponer otras fechas en el calendario: cuánto cambia lo que hace falta mandar ─────
let colectaRetiroVirtual = null;   // retiro recomendado de la colecta virtual que se está armando (AAAA-MM-DD)
let colectaArrastrada = null;   // { id, tipo }
let cambiosPendientes = {};     // id -> { retiro?, ingreso? } (fechas propuestas, todavía sin confirmar)

function parsearFechaLocal(iso) {
    const p = String(iso || '').split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function diasEntreFechas(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function sumarDiasISO(iso, n) {
    const d = parsearFechaLocal(iso);
    d.setDate(d.getDate() + n);
    return claveDiaLocal(d);
}

// Mismo criterio que proyeccion.dia_habil_anterior (lunes a viernes, sin feriados).
function diaHabilAnteriorISO(iso) {
    const d = parsearFechaLocal(iso);
    do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6);
    return claveDiaLocal(d);
}

// Fechas de una colecta si se aplica un cambio (el ingreso acompaña al retiro salvo que se haya movido a mano).
function fechasConCambio(c, cambio) {
    const hueco = diasEntreFechas(parsearFechaLocal(c.fecha_retiro), parsearFechaLocal(c.fecha_ingreso));
    const retiro = (cambio && cambio.retiro) || c.fecha_retiro;
    const ingreso = (cambio && cambio.ingreso) || (cambio && cambio.retiro ? sumarDiasISO(cambio.retiro, hueco) : c.fecha_ingreso);
    return { retiro: retiro, ingreso: ingreso };
}

// Las colectas tal como quedarían con los cambios propuestos.
function colectasEfectivas() {
    return (colectasData || []).map(function (c) {
        const cambio = cambiosPendientes[c.id];
        if (!cambio) return c;
        const f = fechasConCambio(c, cambio);
        const r = Object.assign({}, c, { pendiente: true, fecha_retiro: f.retiro, fecha_ingreso: f.ingreso });
        if (cambio.retiro) r.limite_edicion = diaHabilAnteriorISO(f.retiro) + 'T09:44:00-03:00';
        return r;
    });
}

// Misma cuenta que proyeccion.sugerido_al_ingreso: lo que hay que mandar para llegar al objetivo desde el día en que entra.
function impactoPorIngreso(c, ingresoISO, hoy) {
    hoy = hoy || new Date();
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const diasAntes = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(c.fecha_ingreso)));
    const diasDespues = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(ingresoISO)));
    const filas = [];
    (c.productos || []).forEach(function (p) {
        const it = buscarItemPorSku(p.sku);
        const vpd = it ? Number(it.vpd) : 0;
        if (!it || !(vpd > 0)) return;
        const stock = Number(it.current_stock) || 0;
        const objetivo = Number(it.target_stock_days) || 0;
        const unidades = Number(p.unidades) || 0;
        const otros = Math.max(0, (Number(it.total_incoming) || 0) - unidades);
        const necesario = function (d) { return Math.max(0, Math.round(objetivo * vpd - Math.max(0, stock - vpd * d) - otros)); };
        filas.push({
            titulo: p.titulo,
            unidades: unidades,
            antes: necesario(diasAntes),
            despues: necesario(diasDespues),
            cobertura: Math.round((Math.max(0, stock - vpd * diasDespues) + otros + unidades) / vpd),
            sinStock: stock - vpd * diasDespues <= 0
        });
    });
    return {
        nuevoIngreso: ingresoISO,
        diasAntes: diasAntes,
        diasDespues: diasDespues,
        filas: filas,
        totalDelta: filas.reduce(function (a, f) { return a + (f.despues - f.antes); }, 0)
    };
}

function impactoDeMover(c, nuevaFecha, hoy) {
    return impactoPorIngreso(c, fechasConCambio(c, { retiro: nuevaFecha }).ingreso, hoy);
}

function textoDiferenciaDias(r) {
    const d = r.diasDespues - r.diasAntes;
    return d === 0 ? 'el mismo día que hoy' : (d > 0 ? d + (d === 1 ? ' día más tarde' : ' días más tarde') : (-d) + (d === -1 ? ' día antes' : ' días antes'));
}

function signado(n) {
    return (n > 0 ? '+' : '') + n;
}

function htmlFilasImpacto(r) {
    if (!r.filas.length) return '<div class="pc-fila-nota">No tengo ventas de estos productos para calcular el cambio.</div>';
    const cambian = r.filas.filter(function (f) { return f.despues !== f.antes || f.sinStock; });
    const filas = cambian.slice(0, 8).map(function (f) {
        const clase = f.despues > f.antes ? 'pc-cmp-aviso' : 'pc-info';
        return '<div class="pc-imp-fila"><span>' + escapeHtml(f.titulo) + '</span><span class="' + clase + '">' +
            (f.despues !== f.antes ? 'necesitás ' + escapeHtml(f.despues) + ' u. (' + escapeHtml(signado(f.despues - f.antes)) + ')' : 'sin cambios') +
            (f.sinStock ? ' · sin stock antes de entrar' : '') + '</span></div>';
    }).join('');
    const resumen = cambian.length === 0
        ? 'No cambia lo que necesitás mandar.'
        : 'En total: ' + signado(r.totalDelta) + ' u. respecto de hoy.' + (cambian.length > 8 ? ' Y ' + (cambian.length - 8) + ' productos más.' : '');
    return filas + '<div class="pc-imp-total">' + escapeHtml(resumen) + '</div>';
}

function htmlImpactoMovimiento(c, fecha) {
    const r = impactoDeMover(c, fecha);
    return '<div class="pc-imp-titulo">Si la movés al ' + escapeHtml(nombreDiaColecta(fecha)) + '</div>' +
        '<div class="pc-fila-nota">Entraría a Full el ' + escapeHtml(nombreDiaColecta(r.nuevoIngreso)) + ' (' + escapeHtml(textoDiferenciaDias(r)) + ').</div>' +
        htmlFilasImpacto(r);
}

function textoImpactoMovimiento(c, fecha) {
    const r = impactoDeMover(c, fecha);
    const cambian = r.filas.filter(function (f) { return f.despues !== f.antes; });
    if (!r.filas.length) return 'Entraría a Full el ' + nombreDiaColecta(r.nuevoIngreso) + '.';
    const lineas = cambian.slice(0, 6).map(function (f) { return '- ' + f.titulo + ': necesitás ' + f.despues + ' u. (' + signado(f.despues - f.antes) + ')'; });
    return 'Entraría a Full el ' + nombreDiaColecta(r.nuevoIngreso) + ' (' + textoDiferenciaDias(r) + ').' +
        (cambian.length ? '\n' + lineas.join('\n') + '\nEn total: ' + signado(r.totalDelta) + ' u. respecto de hoy.' : '\nNo cambia lo que necesitás mandar.');
}

// Resumen de lo propuesto, con los botones para confirmar o descartar. Vacío si no hay cambios.
function htmlCajaCambios() {
    const ids = Object.keys(cambiosPendientes);
    if (!ids.length) return '';
    const bloques = ids.map(function (id) {
        const c = (colectasData || []).find(x => Number(x.id) === Number(id));
        if (!c) return '';
        const f = fechasConCambio(c, cambiosPendientes[id]);
        const partes = [];
        if (f.retiro !== c.fecha_retiro) partes.push('retiro: ' + formatearFechaCorta(c.fecha_retiro) + ' → ' + formatearFechaCorta(f.retiro));
        if (f.ingreso !== c.fecha_ingreso) partes.push('ingreso: ' + formatearFechaCorta(c.fecha_ingreso) + ' → ' + formatearFechaCorta(f.ingreso));
        const r = impactoPorIngreso(c, f.ingreso);
        return '<div class="pc-imp-bloque"><div class="pc-imp-titulo">' + escapeHtml(c.codigo) + ' · ' + escapeHtml(partes.join(' · ')) + '</div>' +
            '<div class="pc-fila-nota">Entraría a Full el ' + escapeHtml(nombreDiaColecta(f.ingreso)) + ' (' + escapeHtml(textoDiferenciaDias(r)) + ').</div>' +
            htmlFilasImpacto(r) + '</div>';
    }).join('');
    return '<div class="pc-imp-cabecera">Cambios propuestos (todavía sin confirmar)</div>' + bloques +
        '<div class="pc-fila-nota">Confirmar guarda las fechas en EnvioBot. Después tenés que hacer el mismo cambio en Mercado Libre.</div>' +
        '<div class="pc-imp-acciones"><button type="button" class="btn btn-sm" onclick="confirmarCambiosCalendario()">Confirmar cambios</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="descartarCambiosCalendario()">Descartar</button></div>';
}

function pintarCaja(html) {
    const el = document.getElementById('pc-cal-impacto');
    if (!el) return;
    el.innerHTML = html;
    el.style.display = html ? 'block' : 'none';
}

// Mientras se arrastra: lo que pasaría si se suelta en este día.
function vistaPreviaMovimiento(clave) {
    if (!colectaArrastrada) return;
    if (colectaArrastrada.auto) {
        const el0 = document.getElementById('pc-cal-impacto');
        if (!el0 || el0.dataset.dia === clave) return;
        el0.dataset.dia = clave;
        let v = null;
        try { v = colectaSiguienteVirtual(clave); } catch (e) { v = null; }
        if (!v) return;
        const lista = v.quebran.slice(0, 6).map(c => '<div class="pc-imp-fila"><span>' + escapeHtml(c.it.title) + '</span><span class="pc-cmp-aviso">sin stock el ' + escapeHtml(fechaDeProyeccion(c.quiebre, v.hoy)) + ', antes de que entre</span></div>').join('');
        pintarCaja('<div class="pc-imp-titulo">Si retirás la colecta automática el ' + escapeHtml(nombreDiaColecta(clave)) + '</div>' +
            '<div class="pc-fila-nota">Entra a Full el ' + escapeHtml(nombreDiaColecta(v.ingresoISO)) + '. La fecha recomendada es el ' + escapeHtml(nombreDiaColecta(v.recomendadoISO)) + '.</div>' +
            (v.quebran.length ? lista + '<div class="pc-imp-total">' + escapeHtml(pluralizar(v.quebran.length, 'producto se queda', 'productos se quedan')) + ' sin stock antes de que entre.</div>'
                : '<div class="pc-imp-total">Ningún producto se queda sin stock con esa fecha.</div>'));
        return;
    }
    const c = (colectasData || []).find(x => Number(x.id) === Number(colectaArrastrada.id));
    const el = document.getElementById('pc-cal-impacto');
    if (!el || !c) return;
    if (el.dataset.dia === clave) return;
    el.dataset.dia = clave;
    const base = Object.assign({}, cambiosPendientes[c.id]);
    base[colectaArrastrada.tipo] = clave;
    const f = fechasConCambio(c, base);
    const r = impactoPorIngreso(c, f.ingreso);
    const titulo = colectaArrastrada.tipo === 'retiro'
        ? 'Si la movés al ' + nombreDiaColecta(clave) : 'Si entra a Full el ' + nombreDiaColecta(clave);
    pintarCaja('<div class="pc-imp-titulo">' + escapeHtml(titulo) + '</div>' +
        '<div class="pc-fila-nota">Entraría a Full el ' + escapeHtml(nombreDiaColecta(f.ingreso)) + ' (' + escapeHtml(textoDiferenciaDias(r)) + ').</div>' +
        htmlFilasImpacto(r));
}

function finArrastre() {
    colectaArrastrada = null;
    const el = document.getElementById('pc-cal-impacto');
    if (el) el.dataset.dia = '';
    pintarCaja(htmlCajaCambios());
}

// Clic en una marca: si la colecta se puede modificar abre la edición; si no, lleva a su tarjeta.
function clicEnMarca(id) {
    const c = (colectasData || []).find(x => Number(x.id) === Number(id));
    if (c && c.abierta && c.estado === 'scheduled' && typeof abrirModalEditarEnvio === 'function') {
        abrirModalEditarEnvio(Number(id));
        return;
    }
    irAColecta(id);
}

function arrastrarMarca(ev, id, tipo) {
    ev.dataTransfer.setData('text/plain', 'colecta:' + Number(id) + ':' + tipo);
    colectaArrastrada = { id: Number(id), tipo: tipo };
    ev.dataTransfer.effectAllowed = 'move';
}

function permitirSoltar(ev, clave) {
    ev.preventDefault();
    if (clave) vistaPreviaMovimiento(clave);
    ev.dataTransfer.dropEffect = 'move';
}

// Al soltar no se guarda nada: queda como cambio propuesto hasta que se aprieta "Confirmar cambios".
function soltarEnDia(ev, fecha) {
    ev.preventDefault();
    const partes = (ev.dataTransfer.getData('text/plain') || '').split(':');
    if (partes[0] === 'automatica') {
        let v = null;
        try { v = colectaSiguienteVirtual(); } catch (e) { v = null; }
        colectaArrastrada = null;
        if (v) {
            fijarRetiroAutomatica(fecha === v.recomendadoISO ? null : fecha);
            const m = colectaSiguienteVirtual();
            showToast(m && m.movida ? 'Colecta automática movida al ' + nombreDiaColecta(fecha) + (m.quebran.length ? ': ' + pluralizar(m.quebran.length, 'producto se queda', 'productos se quedan') + ' sin stock antes de que entre.' : '. Ningún producto se queda sin stock.') : 'Volvió a la fecha recomendada.', m && m.quebran.length ? 'error' : 'success', 9000);
        }
        renderizarPanelColecta();
        return;
    }
    if (partes[0] !== 'colecta') return;
    const id = Number(partes[1]);
    const tipo = partes[2];
    const c = (colectasData || []).find(x => Number(x.id) === id);
    if (!c || (tipo !== 'retiro' && tipo !== 'ingreso')) { finArrastre(); return; }
    const cambio = Object.assign({}, cambiosPendientes[id]);
    cambio[tipo] = fecha;
    const f = fechasConCambio(c, cambio);
    if (f.ingreso < f.retiro) {
        finArrastre();
        showToast('El ingreso a Full no puede ser antes del retiro.', 'error');
        return;
    }
    if (tipo === 'retiro' && fecha === c.fecha_retiro) delete cambio.retiro;
    if (tipo === 'ingreso' && fecha === c.fecha_ingreso && !cambio.retiro) delete cambio.ingreso;
    if (Object.keys(cambio).length === 0) delete cambiosPendientes[id]; else cambiosPendientes[id] = cambio;
    colectaArrastrada = null;
    renderizarPanelColecta();
}

function descartarCambiosCalendario() {
    cambiosPendientes = {};
    renderizarPanelColecta();
}

async function confirmarCambiosCalendario() {
    const ids = Object.keys(cambiosPendientes);
    if (!ids.length) return;
    let guardadas = 0;
    for (const id of ids) {
        const cambio = cambiosPendientes[id];
        const cuerpo = {};
        if (cambio.retiro) cuerpo.pickup_date = cambio.retiro;
        if (cambio.ingreso) cuerpo.arrival_date = cambio.ingreso;
        try {
            const res = await fetch(`${API_BASE}/full/inbound/shipments/${Number(id)}/fechas`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(cuerpo)
            });
            const data = await res.json();
            if (!res.ok) {
                showToast(data.error || 'No pude guardar el cambio.', 'error');
                continue;
            }
            delete cambiosPendientes[id];
            guardadas++;
        } catch (e) {
            showToast('Error de conexión: ' + e.message, 'error');
        }
    }
    if (guardadas) {
        showToast('Fechas guardadas en EnvioBot. Ahora hacé el mismo cambio en Mercado Libre.', 'success', 6000);
        cargarDatos();
    } else {
        renderizarPanelColecta();
    }
}

function irAColecta(id) {
    mostrarPestana('colectas');
    const el = document.getElementById('colecta-' + id);
    if (!el) return;
    const det = el.querySelector('details');
    if (det) det.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('pc-destacada');
    setTimeout(function () { el.classList.remove('pc-destacada'); }, 1800);
}

// Una tarjeta por colecta vigente.
// ── Cómo se van agotando los productos de una colecta (proyección día a día) ─────────
const DIAS_PROYECCION = 42;   // seis semanas, igual que el calendario
const SLOTS_SERIE = 5;        // colores distintos a la vez; el resto de los productos va en gris

function normalizarSkuPanel(v) {
    const s = String(v || '').trim().toUpperCase();
    return s.replace(/^0+/, '') || s;
}

// Los cinco colores salieron del validador de paletas (daltonismo y contraste, en modo claro y oscuro), en este orden.
function claseSerie(i) {
    return 'pc-s' + i;
}

// Días que tarda Mercado Libre, desde que recibe la colecta, en dejar los productos en venta. Se cambia en el gráfico y
// queda guardado en este navegador. Hoy es un dato que se carga a mano: ML no lo avisa por ningún lado que podamos leer.
function demoraAcreditacionDias() {
    try {
        const crudo = window.localStorage.getItem('enviobot_demora_acreditacion');
        if (crudo === null || crudo === '') return 2;
        const v = Number(crudo);
        return Number.isFinite(v) && v >= 0 && v <= 14 ? Math.round(v) : 2;
    } catch (e) {
        return 2;
    }
}

function guardarDemoraAcreditacion(valor) {
    try { window.localStorage.setItem('enviobot_demora_acreditacion', String(valor)); } catch (e) { /* sin almacenamiento: se usa el valor por defecto */ }
    renderizarPanelColecta();
}

// Stock de un producto día a día: baja lo que se vende (vpd) y sube cuando la mercadería queda en venta (entra la colecta
// más la demora de ML). Nunca baja de cero. El "nivel de reposición" es lo que se vende en el tiempo que lleva preparar y
// llevar la mercadería (preparación + flete + colchón): si el stock cae por debajo, ya es hora de mandar más.
// Cada punto trae `antes`: el stock justo antes de que entre una colecta ese día (para dibujar el escalón).
function proyeccionProducto(it, colectas, hoy, demora) {
    hoy = hoy || new Date();
    demora = demora === undefined ? demoraAcreditacionDias() : demora;
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const vpd = Number(it && it.vpd) || 0;
    if (!it || !(vpd > 0)) return null;
    const avance = (Number(it.lead_time_days) || 0) + (Number(it.transit_delay_days) || 0) + (Number(it.buffer_days) || 0);
    const umbral = vpd * avance;
    const llegadas = [];
    const entran = {};
    (colectas || []).forEach(function (c) {
        (c.productos || []).forEach(function (p) {
            if (normalizarSkuPanel(p.sku) !== normalizarSkuPanel(it.sku)) return;
            const ingresoCrudo = diasEntreFechas(hoy0, parsearFechaLocal(c.fecha_ingreso));
            // Si ya entró y ya pasó la demora de ML, esas unidades están en el stock de hoy: contarlas de nuevo es doble conteo.
            // Solo se cuentan igual las que ML tiene en proceso (recibidas pero todavía no a la venta).
            if (ingresoCrudo + demora <= 0 && !(Number(c.unidades_en_proceso) > 0)) return;
            const ingresoDia = Math.max(0, ingresoCrudo);
            const dia = ingresoDia + demora;
            if (dia > DIAS_PROYECCION) return;
            entran[dia] = (entran[dia] || 0) + (Number(p.unidades) || 0);
            llegadas.push({ dia: dia, ingresoDia: ingresoDia, unidades: Number(p.unidades) || 0, colectaId: c.id, codigo: c.codigo });
        });
    });
    const ultimaLlegada = llegadas.reduce(function (m, l) { return Math.max(m, l.dia); }, 0);
    const primeraLlegada = llegadas.length ? Math.min.apply(null, llegadas.map(function (l) { return l.dia; })) : null;
    let stock = Number(it.current_stock) || 0;
    const puntos = [];
    let reponerDia = null;
    let quiebreDia = null;
    for (let t = 0; t <= DIAS_PROYECCION; t++) {
        const antes = stock;
        stock += entran[t] || 0;
        puntos.push({ dia: t, antes: antes, stock: stock, cobertura: stock / vpd, coberturaAntes: antes / vpd });
        // El día de reponer cuenta lo que ya viaja: es el primer cruce del nivel DESPUÉS de la última colecta que entra.
        if (reponerDia === null && t >= ultimaLlegada && stock <= umbral) reponerDia = t;
        if (quiebreDia === null && stock <= 0) quiebreDia = t;
        stock = Math.max(0, stock - vpd);
    }
    return { vpd: vpd, avance: avance, umbral: umbral, puntos: puntos, llegadas: llegadas, reponerDia: reponerDia, quiebreDia: quiebreDia,
             primeraLlegada: primeraLlegada, sinStockAntes: quiebreDia !== null && (primeraLlegada === null || quiebreDia < primeraLlegada) };
}

function fechaDeProyeccion(dia, hoy) {
    hoy = hoy || new Date();
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + dia);
    return formatearFechaCorta(claveDiaLocal(d));
}

function textoReponer(proy, hoy) {
    if (!proy) return 'Sin ventas registradas: no puedo proyectar.';
    if (proy.reponerDia === null) return 'No hace falta reponer en las próximas 6 semanas.';
    if (proy.reponerDia === 0) return 'Ya conviene reponer.';
    return 'Reponer antes del ' + fechaDeProyeccion(proy.reponerDia, hoy) + ' (en ' + proy.reponerDia + (proy.reponerDia === 1 ? ' día)' : ' días)');
}

function textoRiesgoStock(proy, hoy) {
    if (!proy || !proy.sinStockAntes) return '';
    return proy.primeraLlegada === null
        ? 'Se queda sin stock el ' + fechaDeProyeccion(proy.quiebreDia, hoy) + ' y no hay colecta en camino.'
        : 'Se queda sin stock el ' + fechaDeProyeccion(proy.quiebreDia, hoy) + ', antes de que entre la colecta.';
}

// ── Piezas de dibujo ──────────────────────────────────────────────────────────────
const GRAF = { ml: 46, mr: 14, mt: 16, mb: 28 };
let contadorGraficos = 0;
let graficosActivos = {};   // id del gráfico -> datos para la cruz y el cartelito

function pasoDeEje(maximo, cuantos) {
    const pasos = [1, 2, 5, 10, 15, 20, 25, 30, 50, 100, 200, 500];
    for (let i = 0; i < pasos.length; i++) if (maximo / pasos[i] <= cuantos) return pasos[i];
    return 1000;
}

function ejesGrafico(ancho, alto, ymax, hoy, dias) {
    dias = dias || DIAS_PROYECCION;
    const w = ancho - GRAF.ml - GRAF.mr, h = alto - GRAF.mt - GRAF.mb;
    const x = function (t) { return GRAF.ml + (t / dias) * w; };
    const y = function (v) { return GRAF.mt + h - (Math.min(v, ymax) / ymax) * h; };
    const paso = dias <= 14 ? 2 : 7;
    let ticks = '';
    for (let t = 0; t <= dias; t += paso) {
        ticks += '<line class="pc-g-rejilla" x1="' + x(t).toFixed(1) + '" y1="' + GRAF.mt + '" x2="' + x(t).toFixed(1) + '" y2="' + (GRAF.mt + h) + '"/>' +
            '<text class="pc-g-txt" x="' + x(t).toFixed(1) + '" y="' + (alto - 9) + '" text-anchor="middle">' + escapeHtml(fechaDeProyeccion(t, hoy)) + '</text>';
    }
    return { x: x, y: y, ticks: ticks, base: GRAF.mt + h, w: w, h: h, ancho: ancho, alto: alto, dias: dias };
}

function ejeYGrafico(e, ymax, sufijo, titulo) {
    const pasoY = pasoDeEje(ymax, 5);
    let s = '';
    for (let v = 0; v <= ymax; v += pasoY) {
        s += '<line class="pc-g-rejilla" x1="' + GRAF.ml + '" y1="' + e.y(v).toFixed(1) + '" x2="' + (e.ancho - GRAF.mr) + '" y2="' + e.y(v).toFixed(1) + '"/>' +
            '<text class="pc-g-txt" x="' + (GRAF.ml - 8) + '" y="' + (e.y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + escapeHtml(v) + (sufijo || '') + '</text>';
    }
    return s + '<text class="pc-g-txt pc-g-titulo-eje" transform="translate(13 ' + (GRAF.mt + e.h / 2).toFixed(1) + ') rotate(-90)" text-anchor="middle">' + escapeHtml(titulo) + '</text>';
}

// Etiqueta en píldora: texto sobre el color de fondo de la tarjeta, así se lee encima de cualquier línea.
function pildoraGrafico(e, x, y, texto, ancla) {
    const ancho = texto.length * 5.35 + 14, alto = 19;
    let x0 = ancla === 'end' ? x - ancho : (ancla === 'middle' ? x - ancho / 2 : x);
    x0 = Math.max(GRAF.ml, Math.min(x0, e.ancho - GRAF.mr - ancho));
    const y0 = Math.max(2, Math.min(y - alto / 2, e.alto - GRAF.mb - alto));
    return '<g class="pc-g-pil"><rect x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + ancho.toFixed(1) + '" height="' + alto + '" rx="9.5"/>' +
        '<text x="' + (x0 + 7).toFixed(1) + '" y="' + (y0 + 13).toFixed(1) + '">' + escapeHtml(texto) + '</text></g>';
}

// Línea con escalón: cuando entra una colecta el stock sube de golpe ese día, no en pendiente.
function trazoProyeccion(e, proy, campo, dias) {
    const antes = campo === 'cobertura' ? 'coberturaAntes' : 'antes';
    const pts = [];
    proy.puntos.filter(function (p) { return p.dia <= dias; }).forEach(function (p) {
        if (p[antes] !== p[campo]) pts.push(e.x(p.dia).toFixed(1) + ',' + e.y(p[antes]).toFixed(1));
        pts.push(e.x(p.dia).toFixed(1) + ',' + e.y(p[campo]).toFixed(1));
    });
    return pts.join(' ');
}

// Raya vertical del día en que una colecta queda en venta, con una franja suave por lo que tarda ML en dejarla en venta.
function marcaColectaGrafico(e, dia, ingresoDia, propia) {
    const xa = e.x(ingresoDia).toFixed(1), xb = e.x(dia).toFixed(1);
    const banda = dia > ingresoDia
        ? '<rect class="pc-g-banda" x="' + xa + '" y="' + GRAF.mt + '" width="' + Math.max(0, e.x(dia) - e.x(ingresoDia)).toFixed(1) + '" height="' + e.h + '"/>' : '';
    return banda + '<line class="pc-g-llega' + (propia ? ' pc-g-propia' : '') + '" x1="' + xb + '" y1="' + GRAF.mt + '" x2="' + xb + '" y2="' + e.base + '"/>';
}

function marcadorGrafico(cx, cy, clase, titulo, grande) {
    return '<circle class="pc-g-marca ' + clase + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (grande ? 6 : 4.5) + '"><title>' + escapeHtml(titulo) + '</title></circle>';
}

// Superficie que escucha el mouse para la cruz y el cartelito.
function capaCruz(e, id) {
    return '<line class="pc-g-cruz" x1="0" y1="' + GRAF.mt + '" x2="0" y2="' + e.base + '" style="display:none"/>' +
        '<rect class="pc-g-captura" x="' + GRAF.ml + '" y="' + GRAF.mt + '" width="' + e.w + '" height="' + e.h + '" ' +
        'onpointermove="moverCruz(event, \'' + id + '\')" onpointerleave="ocultarCruz(\'' + id + '\')"/>';
}

function envolverGrafico(id, svg) {
    return '<div class="pc-chart" id="pc-chart-' + id + '">' + svg + '<div class="pc-g-tip" style="display:none"></div></div>';
}

// ── Un producto: unidades en Full día a día ───────────────────────────────────────
// Con `detalle` sale grande y con cada marca explicada con palabras (es el que se abre al hacer clic).
function svgProducto(it, proy, claseColor, hoy, dias, detalle, idGrafico) {
    dias = dias || DIAS_PROYECCION;
    const ancho = detalle ? 900 : 330, alto = detalle ? 380 : 150;
    const uid = ++contadorGraficos;
    const visibles = proy.puntos.filter(function (p) { return p.dia <= dias; });
    const maxStock = Math.max.apply(null, visibles.map(function (p) { return p.stock; }));
    const ymax = Math.max(maxStock, proy.umbral * 1.5, 1) * 1.08;
    const e = ejesGrafico(ancho, alto, ymax, hoy, dias);
    const trazo = trazoProyeccion(e, proy, 'stock', dias);
    const ultimo = visibles[visibles.length - 1];
    const area = e.x(0).toFixed(1) + ',' + e.base + ' ' + trazo + ' ' + e.x(ultimo.dia).toFixed(1) + ',' + e.base;
    const yU = e.y(proy.umbral);

    let marcas = '';
    proy.llegadas.filter(function (l) { return l.dia <= dias; }).forEach(function (l, i) {
        marcas += marcaColectaGrafico(e, l.dia, l.ingresoDia, false);
        if (detalle) marcas += pildoraGrafico(e, e.x(l.dia) + 6, GRAF.mt + 14 + i * 24, '+' + l.unidades + ' u. en venta el ' + fechaDeProyeccion(l.dia, hoy), 'start');
    });
    if (proy.reponerDia !== null && proy.reponerDia <= dias) {
        const p = proy.puntos[proy.reponerDia];
        marcas += marcadorGrafico(e.x(p.dia), e.y(p.stock), 'pc-g-repone', 'Día de reponer', detalle);
        if (detalle) marcas += pildoraGrafico(e, e.x(p.dia), e.y(p.stock) - 22, 'Reponer antes del ' + fechaDeProyeccion(p.dia, hoy), 'middle');
    }
    if (proy.quiebreDia !== null && proy.quiebreDia <= dias) {
        marcas += marcadorGrafico(e.x(proy.quiebreDia), e.base, 'pc-g-quiebre', 'Se queda sin stock', detalle);
        if (detalle) marcas += pildoraGrafico(e, e.x(proy.quiebreDia), e.base - 24, 'Sin stock el ' + fechaDeProyeccion(proy.quiebreDia, hoy), 'middle');
    }
    if (detalle) {
        marcas += marcadorGrafico(e.x(0), e.y(proy.puntos[0].stock), 'pc-g-hoy', 'Hoy', true) +
            pildoraGrafico(e, e.x(0) + 10, e.y(proy.puntos[0].stock) - 20, 'Hoy: ' + Math.round(proy.puntos[0].stock) + ' u.', 'start');
    }
    const zona = '<rect class="pc-g-zona" x="' + GRAF.ml + '" y="' + yU.toFixed(1) + '" width="' + e.w + '" height="' + (e.base - yU).toFixed(1) + '"/>' +
        '<line class="pc-g-umbral" x1="' + GRAF.ml + '" y1="' + yU.toFixed(1) + '" x2="' + (ancho - GRAF.mr) + '" y2="' + yU.toFixed(1) + '"/>';
    const etiquetaZona = detalle
        ? pildoraGrafico(e, ancho - GRAF.mr - 4, yU + 18, 'Zona de reposición: menos de ' + Math.round(proy.umbral) + ' u. (' + Math.round(proy.avance) + ' días de venta)', 'end') : '';
    const ejeY = detalle ? ejeYGrafico(e, ymax, '', 'Unidades en Full')
        : '<text class="pc-g-txt" x="' + (GRAF.ml - 8) + '" y="' + (yU + 3.5).toFixed(1) + '" text-anchor="end">' + escapeHtml(Math.round(proy.umbral)) + '</text>' +
          '<text class="pc-g-txt" x="' + (GRAF.ml - 8) + '" y="' + (e.base + 3.5) + '" text-anchor="end">0</text>';
    if (detalle && idGrafico) {
        graficosActivos[idGrafico] = {
            ancho: ancho, dias: dias, ml: GRAF.ml, w: e.w, hoy: hoy,
            filas: function (dia) {
                const p = proy.puntos[dia];
                const llega = proy.llegadas.filter(function (l) { return l.dia === dia; });
                const filas = [{ clave: 'en Full ese día', valor: Math.round(p.stock) + ' u.', slot: null, color: true },
                               { clave: 'de venta le quedan', valor: Math.round(p.cobertura) + ' días', slot: null, color: false }];
                llega.forEach(function (l) { filas.push({ clave: 'entran: queda en venta la colecta ' + numeroCorto(l.codigo), valor: '+' + l.unidades + ' u.', slot: null, color: false }); });
                return filas;
            }
        };
    }
    const svg = '<svg class="pc-graf ' + claseColor + (detalle ? ' pc-graf-grande' : '') + '" viewBox="0 0 ' + ancho + ' ' + alto + '" role="img" aria-label="' + escapeHtml('Proyección de ' + it.title) + '">' +
        '<defs><linearGradient id="pcg-' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color: var(--c); stop-opacity: 0.28"/><stop offset="1" style="stop-color: var(--c); stop-opacity: 0.02"/></linearGradient></defs>' +
        e.ticks + ejeY + zona + etiquetaZona +
        '<polygon class="pc-g-area" style="fill: url(#pcg-' + uid + ')" points="' + area + '"/>' +
        '<polyline class="pc-g-linea" points="' + trazo + '"/>' + marcas +
        (detalle && idGrafico ? capaCruz(e, idGrafico) : '') + '</svg>';
    return detalle && idGrafico ? envolverGrafico(idGrafico, svg) : svg;
}

function htmlProyeccionProductos(c, colectas, hoy, dias, demora) {
    const filas = (c.productos || []).map(function (p) {
        const it = buscarItemPorSku(p.sku);
        const proy = it ? proyeccionProducto(it, colectas, hoy, demora) : null;
        return { p: p, it: it, proy: proy };
    });
    filas.sort(function (a, b) {
        const ra = a.proy && a.proy.reponerDia !== null ? a.proy.reponerDia : 999;
        const rb = b.proy && b.proy.reponerDia !== null ? b.proy.reponerDia : 999;
        const sa = a.proy && a.proy.sinStockAntes ? 0 : 1, sb = b.proy && b.proy.sinStockAntes ? 0 : 1;
        return sa - sb || ra - rb;
    });
    return '<div class="pc-fila-nota pc-graf-leyenda">Cada gráfico muestra las unidades que quedan en Full día a día. Tocá uno para agrandarlo y ver el detalle.</div>' +
        '<div class="pc-graf-grilla">' + filas.map(function (f) {
        const titulo = f.it ? f.it.title : f.p.titulo;
        const cuerpo = f.proy ? svgProducto(f.it, f.proy, claseColorColecta(c), hoy, dias, false) : '';
        const clase = f.proy && f.proy.reponerDia !== null && f.proy.reponerDia <= 7 ? 'pc-cmp-aviso' : 'pc-fila-nota';
        const abre = f.proy ? ' data-sku="' + escapeHtml(f.p.sku) + '" onclick="abrirDetalleProducto(' + Number(c.id) + ', this.dataset.sku)" title="Tocá para agrandar" role="button" tabindex="0"' : '';
        return '<div class="pc-graf-item' + (f.proy ? ' pc-graf-click' : '') + '"' + abre + '><div class="pc-graf-titulo">' + escapeHtml(titulo) + '</div>' + cuerpo +
            '<div class="' + clase + '">' + escapeHtml(textoReponer(f.proy, hoy)) + '</div>' +
            (textoRiesgoStock(f.proy, hoy) ? '<div class="pc-cmp-aviso">' + escapeHtml(textoRiesgoStock(f.proy, hoy)) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
}

// ── Todos juntos ──────────────────────────────────────────────────────────────────
function seriesDeColecta(c, colectas, hoy, demora) {
    const series = [];
    (c.productos || []).forEach(function (p) {
        const it = buscarItemPorSku(p.sku);
        const proy = it ? proyeccionProducto(it, colectas, hoy, demora) : null;
        if (proy) series.push({ it: it, proy: proy, sku: p.sku, clave: normalizarSkuPanel(p.sku) });
    });
    return series;
}

function urgenciaSerie(s) {
    return (s.proy.sinStockAntes ? 0 : 1000) + (s.proy.reponerDia === null ? 999 : s.proy.reponerDia);
}

// Qué productos van en color: por defecto los 5 que antes hay que reponer; el resto queda en gris.
function resaltadosPorDefecto(series) {
    const slots = {};
    series.slice().sort(function (a, b) { return urgenciaSerie(a) - urgenciaSerie(b); }).slice(0, SLOTS_SERIE)
        .forEach(function (s, i) { slots[s.clave] = i; });
    return slots;
}

// Todos los productos de la colecta en un mismo gráfico: días de venta que le quedan a cada uno, así se pueden comparar.
function htmlTodosJuntos(c, colectas, hoy, dias, demora, estado) {
    estado = estado || {};
    const series = seriesDeColecta(c, colectas, hoy, demora);
    if (!series.length) return '<div class="pc-fila-nota">No tengo ventas de estos productos para proyectar.</div>';
    const slots = estado.slots || resaltadosPorDefecto(series);
    const idG = 'juntos-' + Number(c.id);
    const avance = Math.max.apply(null, series.map(function (s) { return s.proy.avance; }));
    const objetivo = Math.max.apply(null, series.map(function (s) { return Number(s.it.target_stock_days) || 0; }));
    const enColor = series.filter(function (s) { return slots[s.clave] !== undefined; });
    const maxEnfocado = Math.max.apply(null, (enColor.length ? enColor : series).map(function (s) {
        return Math.max.apply(null, s.proy.puntos.filter(function (p) { return p.dia <= dias; }).map(function (p) { return p.cobertura; }));
    }));
    const tope = Math.max(objetivo * 3, 60);
    const ymax = Math.min(Math.max(maxEnfocado * 1.08, objetivo * 1.4, avance * 1.6, 10), tope);
    const ancho = 760, alto = 300;
    const e = ejesGrafico(ancho, alto, ymax, hoy, dias);
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

    let colectasMarcas = '';
    let pildoras = '';
    let fila = 0;
    (colectas || []).forEach(function (col) {
        const ingresoDia = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(col.fecha_ingreso)));
        const dia = ingresoDia + demora;
        if (dia > dias) return;
        colectasMarcas += marcaColectaGrafico(e, dia, ingresoDia, Number(col.id) === Number(c.id));
        pildoras += pildoraGrafico(e, e.x(dia) + 6, GRAF.mt + 14 + (fila++) * 24, 'Colecta ' + numeroCorto(col.codigo) + ' en venta el ' + fechaDeProyeccion(dia, hoy), 'start');
    });

    const grises = series.filter(function (s) { return slots[s.clave] === undefined; });
    const trazarSerie = function (s) {
        const slot = slots[s.clave];
        const pts = trazoProyeccion(e, s.proy, 'cobertura', dias);
        const clase = slot === undefined ? 'pc-g-gris' : claseSerie(slot);
        return '<polyline class="pc-g-hit" points="' + pts + '" data-k="' + escapeHtml(s.clave) + '" data-sku="' + escapeHtml(s.sku) + '" ' +
            'onpointermove="moverSobreSerie(event, \'' + idG + '\', this.dataset.k)" onpointerleave="salirDeSerie(\'' + idG + '\', ' + Number(c.id) + ')" ' +
            'onclick="abrirDetalleProducto(' + Number(c.id) + ', this.dataset.sku)"></polyline>' +
            '<polyline class="pc-g-serie ' + clase + '" points="' + pts + '" data-k="' + escapeHtml(s.clave) + '"/>';
    };
    const lineas = grises.map(trazarSerie).join('') + enColor.map(trazarSerie).join('');

    const lineaRef = function (valor, clase, texto, desplaza) {
        return '<line class="' + clase + '" x1="' + GRAF.ml + '" y1="' + e.y(valor).toFixed(1) + '" x2="' + (ancho - GRAF.mr) + '" y2="' + e.y(valor).toFixed(1) + '"/>' +
            pildoraGrafico(e, ancho - GRAF.mr - 4, e.y(valor) + desplaza, texto, 'end');
    };
    const referencias = lineaRef(avance, 'pc-g-umbral', 'Hora de reponer: menos de ' + Math.round(avance) + ' días', 14) +
        lineaRef(objetivo, 'pc-g-objetivo', 'Tu objetivo: ' + Math.round(objetivo) + ' días', -14);

    const porClave = {};
    series.forEach(function (s2) { porClave[s2.clave] = { serie: s2, slot: slots[s2.clave] }; });
    graficosActivos[idG] = { tipo: 'juntos', ancho: ancho, alto: alto, dias: dias, ml: GRAF.ml, w: e.w, hoy: hoy, x: e.x, y: e.y, porClave: porClave };

    const svg = '<svg class="pc-graf pc-graf-ancho" viewBox="0 0 ' + ancho + ' ' + alto + '" role="img" aria-label="Días de venta que le quedan a cada producto de la colecta">' +
        e.ticks + ejeYGrafico(e, ymax, '', 'Días de venta que le quedan') + referencias + colectasMarcas + lineas + pildoras + '<circle class="pc-g-hover" r="5.5" style="display:none"/></svg>';

    const chips = series.slice().sort(function (a, b) { return urgenciaSerie(a) - urgenciaSerie(b); }).map(function (s) {
        const slot = slots[s.clave];
        const clase = slot === undefined ? 'pc-chip pc-chip-gris' : 'pc-chip ' + claseSerie(slot);
        return '<button type="button" class="' + clase + '" data-k="' + escapeHtml(s.clave) + '" onclick="alternarSerie(' + Number(c.id) + ', this.dataset.k)" ' +
            'onmouseenter="resaltarSerie(' + Number(c.id) + ', this.dataset.k)" onmouseleave="resaltarSerie(' + Number(c.id) + ', null)" ' +
            'title="' + escapeHtml(textoReponer(s.proy, hoy) + (slot === undefined ? ' · Tocá para resaltarlo' : ' · Tocá para sacarle el color')) + '"><span class="pc-chip-punto"></span>' + escapeHtml(s.it.title) + '</button>';
    }).join('');

    const rangos = [14, 28, 42].map(function (d) {
        return '<button type="button" class="pc-tab' + (d === dias ? ' pc-tab-activo' : '') + '" onclick="cambiarRangoProyeccion(' + Number(c.id) + ', ' + d + ')">' + (d / 7) + ' semanas</button>';
    }).join('');
    const cuando = series.filter(function (s) { return s.proy.reponerDia !== null; })
        .sort(function (a, b) { return a.proy.reponerDia - b.proy.reponerDia; }).slice(0, 5)
        .map(function (s) {
            const slot = slots[s.clave];
            return '<button type="button" class="pc-chip-mini ' + (slot === undefined ? 'pc-s-gris' : claseSerie(slot)) + '" data-sku="' + escapeHtml(s.sku) + '" onclick="abrirDetalleProducto(' + Number(c.id) + ', this.dataset.sku)" title="Tocá para ver el detalle"><span class="pc-chip-punto"></span>' + escapeHtml(s.it.title) + ': ' + escapeHtml(textoReponer(s.proy, hoy)) + '</button>';
        }).join('');

    const vistaTabla = !!estado.tabla;
    return '<div class="pc-zoom"><span class="pc-fila-nota">Acercar:</span>' + rangos +
        '<button type="button" class="pc-tab" onclick="restablecerResaltados(' + Number(c.id) + ')">Los 5 más urgentes</button>' +
        '<button type="button" class="pc-tab" onclick="quitarResaltados(' + Number(c.id) + ')">Sin colores</button>' +
        '<button type="button" class="pc-tab' + (vistaTabla ? ' pc-tab-activo' : '') + '" onclick="alternarTabla(' + Number(c.id) + ')">' + (vistaTabla ? 'Ver gráfico' : 'Ver como tabla') + '</button></div>' +
        (vistaTabla ? htmlTablaProyeccion(series, hoy, slots)
            : '<div class="pc-chips">' + chips + '</div>' + envolverGrafico(idG, svg)) +
        '<div class="pc-fila-nota pc-graf-pie">Cada línea es un producto: cuántos días de venta le quedan. Resaltamos en color los 5 que antes hay que reponer; el resto va en gris. ' +
        'Tocá un producto de arriba para sumarle o sacarle el color. Pasá el mouse por una línea para resaltarla y ver sus números; tocala para abrir el detalle. ' +
        'La raya vertical es el día en que una colecta queda en venta; la franja gris antes es lo que tarda Mercado Libre en dejarla en venta.</div>' +
        (cuando ? '<div class="pc-imp-cabecera" style="margin-top:8px;">Cuándo reponer (los primeros)</div><div class="pc-chips">' + cuando + '</div>' : '');
}

// La misma información que el gráfico, en números (para leerla sin depender del color).
function htmlTablaProyeccion(series, hoy, slots) {
    const fila = function (s) {
        const dias = function (d) { return Math.round(s.proy.puntos[d].cobertura) + ' d'; };
        const slot = slots ? slots[s.clave] : undefined;
        return '<tr><td><span class="pc-chip-punto ' + (slot === undefined ? 'pc-s-gris' : claseSerie(slot)) + '"></span> ' + escapeHtml(s.it.title) + '</td>' +
            '<td class="pc-num">' + dias(0) + '</td><td class="pc-num">' + dias(Math.min(14, DIAS_PROYECCION)) + '</td><td class="pc-num">' + dias(Math.min(28, DIAS_PROYECCION)) + '</td>' +
            '<td class="pc-num">' + dias(DIAS_PROYECCION) + '</td><td>' + escapeHtml(s.proy.reponerDia === null ? 'No hace falta' : fechaDeProyeccion(s.proy.reponerDia, hoy)) + '</td>' +
            '<td>' + escapeHtml(s.proy.quiebreDia === null ? '-' : fechaDeProyeccion(s.proy.quiebreDia, hoy)) + '</td></tr>';
    };
    return '<table class="pc-table pc-tabla-proy"><thead><tr><th>Producto</th><th class="pc-num">Hoy</th><th class="pc-num">En 2 semanas</th><th class="pc-num">En 4 semanas</th><th class="pc-num">En 6 semanas</th><th>Reponer antes del</th><th>Sin stock el</th></tr></thead><tbody>' +
        series.slice().sort(function (a, b) { return urgenciaSerie(a) - urgenciaSerie(b); }).map(fila).join('') + '</tbody></table>' +
        '<div class="pc-fila-nota">Días de venta que le quedan a cada producto (d = días), contando lo que ya viaja en las colectas.</div>';
}

// ── Detalle de un producto (ventana) ──────────────────────────────────────────────
// Los números detrás del gráfico, en palabras: qué se vende, qué hay, qué viene y cuándo reponer.
function htmlDatosProducto(it, proy, colectas, hoy, demora) {
    const dec = function (n) { return (Math.round(n * 10) / 10).toLocaleString('es-AR'); };
    const hoyStock = Number(it.current_stock) || 0;
    const llegadas = proy.llegadas.slice().sort(function (a, b) { return a.dia - b.dia; }).map(function (l) {
        const col = colectas.find(x => Number(x.id) === Number(l.colectaId));
        return '<li><b>+' + escapeHtml(l.unidades) + ' u.</b> de la colecta ' + escapeHtml(col ? numeroCorto(col.codigo) : '') +
            ': entra a Full el ' + escapeHtml(fechaDeProyeccion(l.ingresoDia, hoy)) + ' y queda en venta el ' + escapeHtml(fechaDeProyeccion(l.dia, hoy)) +
            (demora ? ' (' + escapeHtml(demora) + (demora === 1 ? ' día' : ' días') + ' de demora de Mercado Libre)' : '') + '.</li>';
    }).join('') || '<li>No tiene ninguna colecta en camino.</li>';
    const riesgo = textoRiesgoStock(proy, hoy);
    return '<div class="pc-resumen-datos">' +
        '<div class="pc-resumen-dato"><span>Vendés por día</span><b>' + escapeHtml(dec(Number(it.vpd_base) > 0 ? Number(it.vpd_base) : proy.vpd)) + ' u.</b>' +
        (Number(it.vpd_base) > 0 && Math.abs(Number(it.vpd_base) - proy.vpd) >= 0.1 ? '<small>promedio de 28 días; el gráfico usa ' + escapeHtml(dec(proy.vpd)) + ' u. con margen por lo que varía la venta</small>' : '') + '</div>' +
        '<div class="pc-resumen-dato"><span>Hoy en Full</span><b>' + escapeHtml(dec(hoyStock)) + ' u.</b><small>alcanzan para ' + escapeHtml(Math.round(hoyStock / proy.vpd)) + ' días</small></div>' +
        '<div class="pc-resumen-dato"><span>Tu objetivo</span><b>' + escapeHtml(Math.round(Number(it.target_stock_days) || 0)) + ' días</b><small>de stock que querés tener</small></div>' +
        '<div class="pc-resumen-dato"><span>Nivel de reposición</span><b>' + escapeHtml(Math.round(proy.umbral)) + ' u.</b><small>' + escapeHtml(it.lead_time_days) + ' de preparación + ' + escapeHtml(it.transit_delay_days) + ' de flete + ' + escapeHtml(it.buffer_days) + ' de colchón = ' + escapeHtml(Math.round(proy.avance)) + ' días de venta</small></div>' +
        '</div>' +
        '<div class="pc-imp-cabecera">Qué le entra</div><ul class="pc-lista-datos">' + llegadas + '</ul>' +
        '<div class="pc-imp-cabecera">Qué hacer</div><div class="' + (proy.reponerDia !== null && proy.reponerDia <= 7 ? 'pc-cmp-aviso' : 'pc-fila-nota') + '">' + escapeHtml(textoReponer(proy, hoy)) + '</div>' +
        (riesgo ? '<div class="pc-cmp-aviso">' + escapeHtml(riesgo) + '</div>' : '') +
        '<div class="pc-fila-nota" style="margin-top:10px;">Cómo leer el gráfico: la línea son las unidades que quedan en Full cada día. Baja lo que vendés y sube de golpe cuando una colecta queda en venta. ' +
        'La zona naranja es la de reposición: cuando la línea entra ahí, hay que mandar más. El punto naranja es ese día. El punto rojo, el día en que se queda sin stock. ' +
        'La franja gris es lo que tarda Mercado Libre en dejar en venta lo que recibe. Pasá el mouse por el gráfico para ver cada día.</div>';
}

// Los gráficos de producto son ventanas flotantes: se arrastran del título, se agrandan desde la esquina y puede haber
// varias abiertas para comparar productos. Cada una se cierra con su botón; Escape cierra la de arriba.
let ventanasGrafico = [];      // ids de las abiertas, la última es la que está arriba
let zVentanaGrafico = 1400;

function cerrarDetalleProducto(idProducto) {
    const cual = idProducto === undefined ? ventanasGrafico[ventanasGrafico.length - 1] : 'pc-ventana-' + Number(idProducto);
    if (cual === undefined) return;
    const m = document.getElementById(cual);
    if (m) m.remove();
    ventanasGrafico = ventanasGrafico.filter(x => x !== cual);
    actualizarBarraVentanas();
}

function cerrarTodasLasVentanas() {
    ventanasGrafico.slice().forEach(id => { const m = document.getElementById(id); if (m) m.remove(); });
    ventanasGrafico = [];
    actualizarBarraVentanas();
}

// Con dos o más ventanas abiertas aparece una barra para repartirlas por toda la pantalla (una al lado de la otra) o cerrarlas.
function actualizarBarraVentanas() {
    let barra = document.getElementById('pc-barra-ventanas');
    if (ventanasGrafico.length < 2) { if (barra) barra.remove(); return; }
    if (!barra) {
        barra = document.createElement('div');
        barra.id = 'pc-barra-ventanas';
        barra.className = 'pc-barra-ventanas';
        document.body.appendChild(barra);
    }
    barra.innerHTML = '<span>' + ventanasGrafico.length + ' gráficos abiertos</span>' +
        '<button type="button" class="btn btn-primary btn-sm" onclick="acomodarVentanas()" title="Reparte todas las ventanas por la pantalla para verlas juntas">Acomodar en pantalla</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="cerrarTodasLasVentanas()">Cerrar todas</button>';
}

function acomodarVentanas() {
    const n = ventanasGrafico.length;
    if (!n) return;
    const W = window.innerWidth, H = window.innerHeight, sep = 8, arriba = 48;
    const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * W / Math.max(1, H - arriba)))));
    const filas = Math.ceil(n / cols);
    const ancho = Math.floor((W - sep * (cols + 1)) / cols);
    const alto = Math.floor((H - arriba - sep * (filas + 1) + sep) / filas);
    ventanasGrafico.forEach((id, k) => {
        const m = document.getElementById(id);
        if (!m || !m.style) return;
        m.style.left = (sep + (k % cols) * (ancho + sep)) + 'px';
        m.style.top = (arriba + Math.floor(k / cols) * (alto + sep)) + 'px';
        m.style.width = ancho + 'px';
        m.style.height = alto + 'px';
        m.style.maxHeight = 'none';
    });
}

function traerVentanaAlFrente(idProducto) {
    const id = typeof idProducto === 'number' ? 'pc-ventana-' + idProducto : idProducto;
    const m = document.getElementById(id);
    if (!m || !m.style) return;
    zVentanaGrafico += 1;
    m.style.zIndex = zVentanaGrafico;
    ventanasGrafico = ventanasGrafico.filter(x => x !== id).concat(id);
}

function iniciarArrastreVentana(ev, idProducto) {
    const id = 'pc-ventana-' + Number(idProducto);
    if (ev.target && ev.target.closest && ev.target.closest('button')) return;
    const m = document.getElementById(id);
    if (!m) return;
    traerVentanaAlFrente(idProducto);
    const caja = m.getBoundingClientRect();
    const dx = ev.clientX - caja.left, dy = ev.clientY - caja.top;
    ev.preventDefault();
    const mover = e => {
        const x = Math.min(Math.max(0, e.clientX - dx), window.innerWidth - 80);
        const y = Math.min(Math.max(0, e.clientY - dy), window.innerHeight - 40);
        m.style.left = x + 'px';
        m.style.top = y + 'px';
    };
    const soltar = () => {
        document.removeEventListener('pointermove', mover);
        document.removeEventListener('pointerup', soltar);
    };
    document.addEventListener('pointermove', mover);
    document.addEventListener('pointerup', soltar);
}

function abrirDetalleProducto(colectaId, sku) {
    const c = colectasEfectivas().find(x => Number(x.id) === Number(colectaId));
    mostrarGraficoProducto(buscarItemPorSku(sku), c || null);
}

// Gráfico de un producto desde el listado: no hace falta que esté en una colecta.
function abrirGraficoDeProducto(id) {
    mostrarGraficoProducto((itemsData || []).find(x => Number(x.id) === Number(id)) || null, null);
}

function mostrarGraficoProducto(it, c) {
    const hoy = new Date();
    const demora = demoraAcreditacionDias();
    const colectas = colectasEfectivas();
    if (!it) return;
    const idVentana = 'pc-ventana-' + Number(it.id);
    if (document.getElementById(idVentana)) { traerVentanaAlFrente(idVentana); return; }   // ya está abierta: se trae al frente
    const proy = proyeccionProducto(it, colectas, hoy, demora);
    const modal = document.createElement('div');
    modal.id = idVentana;
    modal.className = 'pc-ventana';
    const n = ventanasGrafico.length;
    const ancho = Math.min(760, (typeof window !== 'undefined' ? window.innerWidth : 1000) - 16);
    const izq = Math.max(8, Math.min(((typeof window !== 'undefined' ? window.innerWidth : 1000) - ancho) / 2 + n * 28, (typeof window !== 'undefined' ? window.innerWidth : 1000) - ancho - 8));
    zVentanaGrafico += 1;
    modal.setAttribute('style', 'left:' + Math.round(izq) + 'px;top:' + (70 + (n % 8) * 28) + 'px;width:' + ancho + 'px;z-index:' + zVentanaGrafico + ';');
    modal.setAttribute('onmousedown', 'traerVentanaAlFrente(' + Number(it.id) + ')');
    const cabecera = '<div class="pc-modal-cab pc-ventana-cab" onpointerdown="iniciarArrastreVentana(event, ' + Number(it.id) + ')" title="Arrastrá para mover la ventana"><div><div class="pc-hero-titulo">' + escapeHtml(it.title) + '</div>' +
        '<div class="pc-hero-sub">' + (it.pausado ? 'Pausada en Mercado Libre. ' : (it.pausa_por_quiebre ? 'Pausada por Mercado Libre al quedarse sin stock. ' : '')) + (proy ? 'Cómo se va agotando en las próximas 6 semanas' : 'Sin ventas registradas: no puedo proyectar') + '</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="cerrarDetalleProducto(' + Number(it.id) + ')">Cerrar</button></div>';
    const cuerpo = proy
        ? svgProducto(it, proy, c ? claseColorColecta(c) : 'pc-c0', hoy, DIAS_PROYECCION, true, 'detalle-' + (c ? Number(c.id) : 'p') + '-' + Number(it.id)) +
          htmlDatosProducto(it, proy, colectas, hoy, demora)
        : '<div class="pc-vacio">Este producto no vendió en los últimos 30 días, así que no hay curva para dibujar. Hoy tiene ' + escapeHtml(it.current_stock) + ' u. en Full.</div>';
    modal.innerHTML = '<div role="dialog" aria-label="Gráfico de ' + escapeHtml(it.title) + '">' + cabecera + cuerpo + '</div>';
    document.body.appendChild(modal);
    ventanasGrafico.push(idVentana);
    actualizarBarraVentanas();
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') cerrarDetalleProducto();
    });
}

// ── Cruz y cartelito al pasar el mouse ────────────────────────────────────────────
// La cruz se pega al día más cercano; el cartelito lista el valor de cada producto en ese día.
// Los nombres vienen de afuera: van con textContent, nunca con innerHTML.
function diaBajoElMouse(ev, g) {
    const svg = ev.currentTarget.ownerSVGElement;
    const caja = svg.getBoundingClientRect();
    const px = (ev.clientX - caja.left) * (g.ancho / caja.width);
    return Math.max(0, Math.min(g.dias, Math.round(((px - g.ml) / g.w) * g.dias)));
}

function moverCruz(ev, id) {
    const g = graficosActivos[id];
    const cont = document.getElementById('pc-chart-' + id);
    if (!g || !cont) return;
    const dia = diaBajoElMouse(ev, g);
    const svg = ev.currentTarget.ownerSVGElement;
    const cruz = svg.querySelector('.pc-g-cruz');
    const x = g.ml + (dia / g.dias) * g.w;
    cruz.setAttribute('x1', x); cruz.setAttribute('x2', x); cruz.style.display = '';
    const tip = cont.querySelector('.pc-g-tip');
    tip.textContent = '';
    const cab = document.createElement('div');
    cab.className = 'pc-g-tip-fecha';
    cab.textContent = fechaDeProyeccion(dia, g.hoy);
    tip.appendChild(cab);
    g.filas(dia).forEach(function (f) {
        const fila = document.createElement('div');
        fila.className = 'pc-g-tip-fila';
        if (f.color) {
            const llave = document.createElement('span');
            llave.className = 'pc-g-tip-llave' + (f.slot === null || f.slot === undefined ? '' : ' ' + claseSerie(f.slot));
            fila.appendChild(llave);
        }
        const valor = document.createElement('b');
        valor.textContent = f.valor;
        const nombre = document.createElement('span');
        nombre.textContent = f.clave;
        if (f.valor) fila.appendChild(valor);
        fila.appendChild(nombre);
        tip.appendChild(fila);
    });
    tip.style.display = 'block';
    const caja = svg.getBoundingClientRect();
    const izq = (x / g.ancho) * caja.width;
    tip.style.left = (izq > caja.width * 0.6 ? izq - tip.offsetWidth - 12 : izq + 12) + 'px';
    tip.style.top = '8px';
}

// Lo que dice el cartelito de UN producto en un día: sus números, no los de todos.
function filasTooltipSerie(s, dia, hoy) {
    const p = s.proy.puntos[dia];
    const dec = function (n) { return (Math.round(n * 10) / 10).toLocaleString('es-AR'); };
    const filas = [
        { valor: Math.round(p.cobertura) + ' días', clave: 'de venta le quedan' },
        { valor: dec(p.stock) + ' u.', clave: 'en Full el ' + fechaDeProyeccion(dia, hoy) },
        { valor: dec(s.proy.vpd) + ' u.', clave: 'vendés por día' }
    ];
    return { titulo: s.it.title, filas: filas, nota: textoReponer(s.proy, hoy), riesgo: textoRiesgoStock(s.proy, hoy) };
}

// Pasar el mouse por una línea: se resalta ese producto, aparece un punto en el día señalado y un cartelito con sus números.
function moverSobreSerie(ev, id, clave) {
    const g = graficosActivos[id];
    const cont = document.getElementById('pc-chart-' + id);
    if (!g || !cont || !g.porClave[clave]) return;
    const info = g.porClave[clave];
    const svg = ev.currentTarget.ownerSVGElement;
    const caja = svg.getBoundingClientRect();
    const px = (ev.clientX - caja.left) * (g.ancho / caja.width);
    const dia = Math.max(0, Math.min(g.dias, Math.round(((px - g.ml) / g.w) * g.dias)));
    const idColecta = Number(String(id).replace('juntos-', ''));
    resaltarSerie(idColecta, clave);
    const punto = svg.querySelector('.pc-g-hover');
    const p = info.serie.proy.puntos[dia];
    punto.setAttribute('cx', g.x(dia));
    punto.setAttribute('cy', g.y(p.cobertura));
    punto.setAttribute('class', 'pc-g-hover ' + (info.slot === undefined ? 'pc-s-gris' : claseSerie(info.slot)));
    punto.style.display = '';
    const datos = filasTooltipSerie(info.serie, dia, g.hoy);
    const tip = cont.querySelector('.pc-g-tip');
    tip.textContent = '';
    const titulo = document.createElement('div');
    titulo.className = 'pc-g-tip-titulo';
    titulo.textContent = datos.titulo;
    tip.appendChild(titulo);
    datos.filas.forEach(function (f) {
        const fila = document.createElement('div');
        fila.className = 'pc-g-tip-fila';
        const valor = document.createElement('b');
        valor.textContent = f.valor;
        const texto = document.createElement('span');
        texto.textContent = f.clave;
        fila.appendChild(valor);
        fila.appendChild(texto);
        tip.appendChild(fila);
    });
    [datos.nota, datos.riesgo].forEach(function (t, i) {
        if (!t) return;
        const n = document.createElement('div');
        n.className = i === 1 ? 'pc-g-tip-aviso' : 'pc-g-tip-nota';
        n.textContent = t;
        tip.appendChild(n);
    });
    const pie = document.createElement('div');
    pie.className = 'pc-g-tip-pie';
    pie.textContent = 'Tocá la línea para ver el detalle';
    tip.appendChild(pie);
    tip.style.display = 'block';
    const x = ev.clientX - caja.left, y = ev.clientY - caja.top;
    tip.style.left = (x > caja.width * 0.6 ? x - tip.offsetWidth - 14 : x + 14) + 'px';
    tip.style.top = Math.max(4, Math.min(y + 14, caja.height - tip.offsetHeight - 4)) + 'px';
}

function salirDeSerie(id, idColecta) {
    resaltarSerie(idColecta, null);
    const cont = document.getElementById('pc-chart-' + id);
    if (!cont) return;
    const punto = cont.querySelector('.pc-g-hover');
    if (punto) punto.style.display = 'none';
    const tip = cont.querySelector('.pc-g-tip');
    if (tip) tip.style.display = 'none';
}

function ocultarCruz(id) {
    const cont = document.getElementById('pc-chart-' + id);
    if (!cont) return;
    const cruz = cont.querySelector('.pc-g-cruz');
    if (cruz) cruz.style.display = 'none';
    const tip = cont.querySelector('.pc-g-tip');
    if (tip) tip.style.display = 'none';
}

// ── Estado de cada tarjeta (el panel se redibuja solo: hay que recordar qué estaba abierto y cómo) ──
function htmlProyeccionColecta(c, hoy) {
    hoy = hoy || new Date();
    const colectas = colectasEfectivas();
    const ef = colectas.find(x => Number(x.id) === Number(c.id)) || c;
    if (!(ef.productos || []).length) return '';
    const estado = Object.assign({ abierta: false, vista: 'juntos', rango: DIAS_PROYECCION }, estadoProyeccion[c.id]);
    const demora = demoraAcreditacionDias();
    return `<details class="pc-detalle"${estado.abierta ? ' open' : ''} ontoggle="recordarProyeccion(${Number(c.id)}, this.open)"><summary>Ver cómo se van agotando los productos</summary>
        <div class="pc-proy" id="pc-proy-${Number(c.id)}" data-vista="${escapeHtml(estado.vista)}">
            <div class="pc-proy-tabs">
                <button type="button" class="pc-tab pc-tab-juntos" onclick="cambiarVistaProyeccion(${Number(c.id)}, 'juntos')">Todos juntos</button>
                <button type="button" class="pc-tab pc-tab-productos" onclick="cambiarVistaProyeccion(${Number(c.id)}, 'productos')">Uno por producto</button>
                <label class="pc-demora">Mercado Libre tarda <input type="number" min="0" max="14" value="${demora}" onchange="guardarDemoraAcreditacion(this.value)"> días en dejar en venta lo que recibe</label>
            </div>
            <div class="pc-proy-productos">${htmlProyeccionProductos(ef, colectas, hoy, estado.rango, demora)}</div>
            <div class="pc-proy-juntos">${htmlTodosJuntos(ef, colectas, hoy, estado.rango, demora, estado)}</div>
        </div></details>`;
}

let estadoProyeccion = {};   // id de colecta -> { abierta, vista, rango, slots, tabla }

function recordarProyeccion(id, abierta) {
    estadoProyeccion[id] = Object.assign({ vista: 'juntos' }, estadoProyeccion[id], { abierta: abierta });
}

function cambiarVistaProyeccion(id, vista) {
    estadoProyeccion[id] = Object.assign({ abierta: true }, estadoProyeccion[id], { vista: vista });
    const el = document.getElementById('pc-proy-' + id);
    if (el) el.setAttribute('data-vista', vista);
}

function cambiarRangoProyeccion(id, dias) {
    estadoProyeccion[id] = Object.assign({ abierta: true, vista: 'juntos' }, estadoProyeccion[id], { rango: dias });
    renderizarPanelColecta();
}

function alternarTabla(id) {
    const est = Object.assign({ abierta: true, vista: 'juntos' }, estadoProyeccion[id]);
    estadoProyeccion[id] = Object.assign(est, { tabla: !est.tabla });
    renderizarPanelColecta();
}

// Resaltar o sacar el color a un producto. Cada uno conserva su color mientras siga resaltado.
function alternarSerie(id, clave) {
    const c = colectasEfectivas().find(x => Number(x.id) === Number(id));
    if (!c) return;
    const series = seriesDeColecta(c, colectasEfectivas(), new Date(), demoraAcreditacionDias());
    const est = Object.assign({ abierta: true, vista: 'juntos' }, estadoProyeccion[id]);
    const slots = Object.assign({}, est.slots || resaltadosPorDefecto(series));
    if (slots[clave] !== undefined) {
        delete slots[clave];
    } else {
        const usados = Object.keys(slots).map(function (k) { return slots[k]; });
        let libre = -1;
        for (let i = 0; i < SLOTS_SERIE; i++) if (usados.indexOf(i) < 0) { libre = i; break; }
        if (libre < 0) {
            if (typeof showToast === 'function') showToast('Podés resaltar hasta ' + SLOTS_SERIE + ' productos a la vez. Sacale el color a uno primero.', 'info');
            return;
        }
        slots[clave] = libre;
    }
    estadoProyeccion[id] = Object.assign(est, { slots: slots, vista: 'juntos', tabla: false });
    renderizarPanelColecta();
}

function restablecerResaltados(id) {
    const est = Object.assign({ abierta: true }, estadoProyeccion[id]);
    delete est.slots;
    estadoProyeccion[id] = Object.assign(est, { vista: 'juntos', tabla: false });
    renderizarPanelColecta();
}

function quitarResaltados(id) {
    estadoProyeccion[id] = Object.assign({ abierta: true }, estadoProyeccion[id], { slots: {}, vista: 'juntos', tabla: false });
    renderizarPanelColecta();
}

// Al pasar el mouse por una línea o un botón: se resalta ese producto y se apagan los demás.
function resaltarSerie(id, clave) {
    const raiz = document.getElementById('pc-proy-' + id);
    if (!raiz) return;
    raiz.querySelectorAll('.pc-g-serie').forEach(function (l) {
        const propia = clave === null || clave === undefined || l.getAttribute('data-k') === clave;
        l.style.opacity = propia ? '' : '0.15';
        l.style.strokeWidth = (clave !== null && clave !== undefined && propia) ? '3.2' : '';
    });
}

const URL_ML_INBOUNDS = 'https://vendedores.mercadolibre.com.ar/shipping/inbounds';

// ── Mercado Libre en la ventana de cada cuenta (pedido de Guillermo, 2026-11-30) ─────────────────────
// Si en esta PC está el programa EnvioBot (agente 1.0.23 o más nuevo, el de Pedidos), todo lo que abre Mercado Libre va a una ventana
// con la sesión guardada de la cuenta que corresponde: la primera vez se entra con esa cuenta y después ya queda. Sin el programa (o en el
// celular) se abre como siempre, en una pestaña. Se pregunta al programa una vez al cargar, así el clic decide en el momento (si se
// esperara la respuesta, el navegador bloquearía la pestaña).
const AGENTE_LOCAL = 'http://127.0.0.1:18234';
const URL_TIENDA_ENVIOBOT = 'https://apps.microsoft.com/detail/9P5398VZM1TQ';
let ventanasML = null;   // null: todavía no se sabe; true: abre el programa; false: pestaña de siempre
function detectarVentanasML() {
    if (ventanasML !== null || typeof fetch === 'undefined' || typeof AbortController === 'undefined') return;
    ventanasML = false;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    fetch(AGENTE_LOCAL + '/ml_ventanas', { signal: ctrl.signal })
        .then(r => r.json()).then(d => { ventanasML = !!(d && d.ok && d.navegador); })
        .catch(() => { ventanasML = false; })
        .finally(() => clearTimeout(t));
}
function esUrlML(url) {
    try {
        const u = new URL(url, window.location.href);
        return u.protocol === 'https:' && /(^|\.)mercadolibre\.com(\.ar)?$/i.test(u.hostname);
    } catch (e) { return false; }
}
// Cuenta de ML a usar cuando la pantalla no dice otra: la elegida arriba o, si hay una sola, esa.
function cuentaMLActual() {
    const cuentas = (typeof currentUser !== 'undefined' && currentUser && currentUser.ml_accounts) || [];
    const elegida = typeof currentAccount !== 'undefined' && currentAccount && currentAccount !== 'all' ? cuentas.find(a => String(a.id) === String(currentAccount)) : null;
    const c = elegida || (cuentas.length === 1 ? cuentas[0] : null);
    return c ? String(c.ml_nickname || c.ml_user_id || '') : '';
}
// La cuenta de varios productos: la de la mayoría.
function cuentaMLDeItems(items) {
    const n = {};
    (items || []).forEach(it => { const c = it && it.account_nickname; if (c) n[c] = (n[c] || 0) + 1; });
    const claves = Object.keys(n);
    return claves.length ? claves.sort((a, b) => n[b] - n[a])[0] : cuentaMLActual();
}
function pedirVentanaML(url, cuenta) {
    fetch(AGENTE_LOCAL + '/abrir_ml_cuenta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url, cuenta: cuenta }) })
        .then(r => r.json())
        .then(d => {
            if (d && d.ok) showToast('Se abrió Mercado Libre en la ventana de la cuenta ' + cuenta + '. La primera vez entrá con esa cuenta; después ya queda.', 'success', 7000);
            else throw new Error('no');
        })
        .catch(() => { ventanasML = false; showToast('No se pudo abrir la ventana de la cuenta. Tocá de nuevo para abrirlo en una pestaña.', 'error', 7000); });
}
// Abre una página de ML: en la ventana de la cuenta si se puede; si no, en una pestaña. Devuelve false si el navegador bloqueó la pestaña.
function abrirURLML(url, cuenta) {
    cuenta = cuenta || cuentaMLActual();
    if (ventanasML === true && cuenta && esUrlML(url)) { pedirVentanaML(url, cuenta); return true; }
    return !!window.open(url, '_blank', 'noopener');
}
// Cualquier link a Mercado Libre del panel pasa por acá (clic común, sin Ctrl ni rueda). La cuenta sale de data-cuenta-ml del link o de
// lo que lo rodea; si no, la elegida arriba.
if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', function (ev) {
        if (ventanasML !== true || ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        const a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
        if (!a || !esUrlML(a.href)) return;
        const marca = a.closest('[data-cuenta-ml]');
        const cuenta = (marca && marca.getAttribute('data-cuenta-ml')) || cuentaMLActual();
        if (!cuenta) return;
        ev.preventDefault();
        ev.stopPropagation();
        pedirVentanaML(a.href, cuenta);
    }, true);
    detectarVentanasML();
}

// Pantalla de ML donde se agregan y cambian los productos de una colecta ya armada (ML-<número>).
function urlUnidadesMl(codigo) {
    const m = /^ML-(\d{5,})$/.exec(String(codigo || '').trim());
    return m ? `${URL_ML_INBOUNDS}/${m[1]}/units` : null;
}

// Va directo a agregar productos a la colecta en Mercado Libre. Al volver a EnvioBot Full se abre solo "Cargar colecta de ML"
// para subir el PDF que se bajó (el navegador no deja que EnvioBot sepa qué se descargó ni que lo adjunte solo).
let esperandoPdfML = 0;
function agregarEnMercadoLibre(id) {
    const col = (colectasData || []).find(x => Number(x.id) === Number(id));
    const url = col && urlUnidadesMl(col.shipment_code || col.codigo);
    if (!url) { showToast('Esta colecta no tiene número de Mercado Libre.', 'error'); return; }
    esperandoPdfML = Date.now();
    abrirURLML(url, col.cuenta_ml || cuentaMLActual());
    showToast('Cuando termines de agregar los productos en Mercado Libre, tocá "Descargar listado" y volvé a EnvioBot Full: te abro la carga para actualizar la colecta.', 'info', 20000);
}
function alVolverDeMercadoLibre() {
    if (!esperandoPdfML) return;
    if (Date.now() - esperandoPdfML < 4000 || Date.now() - esperandoPdfML > 3 * 3600 * 1000) { if (Date.now() - esperandoPdfML > 3 * 3600 * 1000) esperandoPdfML = 0; return; }
    esperandoPdfML = 0;
    abrirImportarColectaPdf();
    showToast('Si bajaste el listado de la colecta en Mercado Libre, arrastralo acá para actualizarla.', 'info', 9000);
}
if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('focus', alVolverDeMercadoLibre);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) alVolverDeMercadoLibre(); });
}

function urlEnvioMl(codigo) {
    const m = /^ML-(\d{5,})$/.exec(String(codigo || '').trim());
    return m ? `${URL_ML_INBOUNDS}/${m[1]}/details` : URL_ML_INBOUNDS;
}

// Cuenta de Mercado Libre de una colecta, por su id (viene con cada colecta del servidor).
function cuentaMlDeColecta(id) {
    const c = (colectasData || []).concat(colectasRecibidasData || []).find(x => Number(x.id) === Number(id));
    return c && c.cuenta_ml ? c.cuenta_ml : null;
}

function botonesMlColecta(id, codigo, cuenta) {
    cuenta = cuenta || cuentaMlDeColecta(id);
    const url = urlEnvioMl(codigo);
    const esDetalle = url !== URL_ML_INBOUNDS;
    const textoMl = esDetalle ? 'Ver en ML' : 'Gestión Full en ML';
    const idNum = Number(id) > 0 ? Number(id) : 0;
    const codEsc = escapeHtml(String(codigo || ''));
    // Si sabemos de qué cuenta es, avisamos antes de abrir: Mercado Libre solo muestra el envío con esa cuenta.
    const abrir = cuenta
        ? `<button type="button" class="btn btn-secondary btn-sm" onclick="abrirColectaEnMl('${escapeHtml(url)}', '${escapeHtml(String(cuenta).replace(/'/g, ''))}')" title="Abrir este envío en Mercado Libre (cuenta ${escapeHtml(String(cuenta))})">${textoMl} ↗</button>`
        : `<a class="btn btn-secondary btn-sm" href="${escapeHtml(url)}" target="_blank" rel="noopener" title="Abrir este envío en Mercado Libre Full">${textoMl} ↗</a>`;
    return abrir +
        `<button type="button" class="btn btn-secondary btn-sm" onclick="avisarHorarioColecta(${idNum}, '${codEsc}')" title="Pegar el horario de retiro de Mercado Libre y avisar por WhatsApp">Avisar horario WA</button>`;
}

function cerrarColectaEnMl() {
    const m = document.getElementById('pc-modal-ml');
    if (m) m.remove();
}

// Ventana previa a abrir Mercado Libre: la colecta es de una cuenta y ML solo la muestra con esa cuenta.
function abrirColectaEnMl(url, cuenta) {
    if (ventanasML === true && cuenta) { pedirVentanaML(url, cuenta); return; }
    const previo = document.getElementById('pc-modal-ml');
    if (previo) previo.remove();
    const modal = document.createElement('div');
    modal.id = 'pc-modal-ml';
    modal.className = 'pc-modal-fondo';
    modal.setAttribute('onclick', 'cerrarColectaEnMl()');
    modal.innerHTML = '<div class="pc-modal-caja pc-modal-chica" role="dialog" aria-modal="true" onclick="event.stopPropagation()">' +
        '<div class="pc-modal-cab"><div><div class="pc-hero-titulo">Esta colecta es de la cuenta ' + escapeHtml(cuenta) + '</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="cerrarColectaEnMl()">Cerrar</button></div>' +
        '<p class="pc-fila-nota">Mercado Libre solo muestra el envío si estás con esa cuenta. Si en esta computadora entraste con otra, copiá el link, abrí una ventana privada (Ctrl + Shift + N) y pegalo ahí; Mercado Libre te va a pedir que entres con la cuenta <b>' + escapeHtml(cuenta) + '</b>.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">' +
        '<button type="button" class="btn btn-sm" data-copiar="' + escapeHtml(url) + '" onclick="copiarTexto(event, this)">Copiar link</button>' +
        '<a class="btn btn-secondary btn-sm" href="' + escapeHtml(url) + '" target="_blank" rel="noopener" onclick="cerrarColectaEnMl()">Abrir en esta ventana ↗</a></div>' +
        '<p class="pc-fila-nota" style="margin-top:12px;">Para que Mercado Libre se abra siempre en la cuenta correcta, sin pasos de más, instalá el programa EnvioBot (gratis, desde Microsoft Store). No hace falta usar Pedidos ni vincular nada. <a href="' + URL_TIENDA_ENVIOBOT + '" target="_blank" rel="noopener">Instalar EnvioBot ↗</a></p></div>';
    document.body.appendChild(modal);
}

function filasComparativaColecta(c, hoy) {
    hoy = hoy || new Date();
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const dias = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(c.fecha_ingreso)));
    return (c.productos || []).map(function (p) {
        const unidades = Number(p.unidades) || 0;
        const it = buscarItemPorSku(p.sku);
        const vpd = it ? Number(it.vpd) : 0;
        if (!it || !(vpd > 0)) return { titulo: p.titulo, sku: p.sku, ml: unidades, sinDatos: true };
        const stock = Number(it.current_stock) || 0;
        const objetivo = Number(it.target_stock_days) || 0;
        const otros = Math.max(0, (Number(it.total_incoming) || 0) - unidades);
        const propone = Math.max(0, Math.round(objetivo * vpd - Math.max(0, stock - vpd * dias) - otros));
        return {
            titulo: p.titulo,
            sku: p.sku,
            ml: unidades,
            propone: propone,
            dif: propone - unidades,
            cubre: Math.round((Math.max(0, stock - vpd * dias) + otros + unidades) / vpd),
            objetivo: objetivo
        };
    });
}

function htmlComparativaColecta(c) {
    if (c.etapa === 'recibida' || !(c.productos || []).length) return '';
    const filas = filasComparativaColecta(c);
    const conDatos = filas.filter(f => !f.sinDatos);
    if (!conDatos.length) return '';
    const celdaDif = function (f) {
        if (f.sinDatos) return '<span class="pc-cmp-nd">sin ventas para calcular</span>';
        if (f.dif === 0) return '<span class="pc-cmp-igual">igual</span>';
        return f.dif > 0
            ? `<span class="pc-cmp-aviso">faltan ${escapeHtml(f.dif)} u.</span>`
            : `<span class="pc-texto-info">sobran ${escapeHtml(-f.dif)} u.</span>`;
    };
    const cuerpo = filas.map(f => `<tr>
        <td>${escapeHtml(f.titulo)} <span class="pc-sku-inline">${escapeHtml(f.sku)}</span></td>
        <td class="pc-num">${escapeHtml(f.ml)} u.</td>
        <td class="pc-num">${f.sinDatos ? '—' : escapeHtml(f.propone) + ' u.'}</td>
        <td class="pc-num">${celdaDif(f)}</td>
        <td class="pc-num">${f.sinDatos ? '—' : escapeHtml(f.cubre) + ' de ' + escapeHtml(f.objetivo) + ' días'}</td>
    </tr>`).join('');
    const totMl = conDatos.reduce((a, f) => a + f.ml, 0);
    const totEb = conDatos.reduce((a, f) => a + f.propone, 0);
    const difTot = totEb - totMl;
    const resumen = difTot === 0 ? 'Coinciden.'
        : (difTot > 0 ? `EnvioBot propone ${difTot.toLocaleString('es-AR')} u. más.` : `EnvioBot propone ${(-difTot).toLocaleString('es-AR')} u. menos.`);
    return `<details class="pc-detalle pc-comparativa"><summary>Comparar con lo que propone EnvioBot</summary>
        <table class="pc-table"><thead><tr><th>Producto</th><th class="pc-num">En la colecta</th><th class="pc-num">EnvioBot propone</th><th class="pc-num">Diferencia</th><th class="pc-num">Con lo cargado te dura</th></tr></thead>
        <tbody>${cuerpo}</tbody></table>
        <div class="pc-fila-nota" style="margin-top:6px;"><b>Total:</b> ${totMl.toLocaleString('es-AR')} u. en la colecta contra ${totEb.toLocaleString('es-AR')} u. propuestas${conDatos.length < filas.length ? ' (sin contar los que no tienen ventas)' : ''}. ${resumen}
        La propuesta de EnvioBot lleva cada producto al objetivo de días cuando la colecta entra a Full el ${escapeHtml(nombreDiaColecta(c.fecha_ingreso))}.</div>
    </details>`;
}

// Corregir la fecha de retiro de una colecta programada cuya fecha ya pasó (casi seguro un error al cargarla).
function fechaRetiroVencida(c) {
    return c && c.estado === 'scheduled' && String(c.fecha_retiro || '') < claveDiaLocal(new Date());
}

function abrirCorregirFechaColecta(id) {
    const c = (colectasData || []).find(x => Number(x.id) === Number(id));
    if (!c) return;
    const previo = document.getElementById('pc-modal-fecha');
    if (previo) previo.remove();
    const modal = document.createElement('div');
    modal.id = 'pc-modal-fecha';
    modal.className = 'pc-modal-fondo';
    modal.setAttribute('onclick', 'cerrarCorregirFechaColecta()');
    modal.innerHTML = '<div class="pc-modal-caja pc-modal-chica" role="dialog" aria-modal="true" onclick="event.stopPropagation()">' +
        '<div class="pc-modal-cab"><div><div class="pc-hero-titulo">Corregir la fecha de retiro</div>' +
        '<div class="pc-hero-sub">Colecta ' + escapeHtml(numeroColecta(c)) + ': hoy figura para el ' + escapeHtml(formatearFechaCorta(c.fecha_retiro)) + '</div></div>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="cerrarCorregirFechaColecta()">Cerrar</button></div>' +
        '<label class="pc-fila-nota" for="pc-fecha-nueva">Nueva fecha de retiro</label>' +
        '<input type="date" id="pc-fecha-nueva" min="' + escapeHtml(claveDiaLocal(new Date())) + '" style="display:block;margin:6px 0 12px;padding:8px;font-size:15px;">' +
        '<p class="pc-fila-nota">El ingreso a Full se mueve con el retiro. Si ya cargaste la colecta en Mercado Libre con otra fecha, cambiala también allá.</p>' +
        '<div style="display:flex;gap:8px;margin-top:12px;"><button type="button" class="btn btn-sm" onclick="guardarFechaCorregida(' + Number(id) + ')">Guardar fecha</button></div></div>';
    document.body.appendChild(modal);
}

function cerrarCorregirFechaColecta() {
    const m = document.getElementById('pc-modal-fecha');
    if (m) m.remove();
}

async function guardarFechaCorregida(id) {
    const campo = document.getElementById('pc-fecha-nueva');
    const fecha = campo ? campo.value : '';
    if (!fecha) { showToast('Elegí la nueva fecha de retiro.', 'error'); return; }
    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${Number(id)}/fechas`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ pickup_date: fecha })
        });
        const data = await res.json();
        if (!res.ok) { showToast(data.error || 'No pude guardar la fecha.', 'error'); return; }
        cerrarCorregirFechaColecta();
        showToast('Fecha corregida en EnvioBot. Si la colecta ya está cargada en Mercado Libre, hacé el mismo cambio allá.', 'success', 6000);
        cargarDatos();
    } catch (e) {
        showToast('Error de conexión: ' + e.message, 'error');
    }
}

function tarjetaDeColecta(c) {
    const programada = c.estado === 'scheduled';
    const resto = programada ? textoCuentaRegresiva(c.limite_edicion) : null;
    const ms = programada ? new Date(c.limite_edicion).getTime() - Date.now() : 0;
    const clase = !programada ? '' : (!resto ? 'pc-cerrada' : (ms <= 3600000 ? 'pc-urgente' : ''));
    const lim = textoLimiteEdicion(c.limite_edicion);
    const enProceso = Number(c.unidades_en_proceso || 0);
    const recibida = c.etapa === 'recibida';
    const estado = recibida
        ? (enProceso > 0
            ? `Mercado Libre ya la recibió y la está procesando. Todavía faltan poner a la venta ${enProceso.toLocaleString('es-AR')} unidades.`
            : 'Mercado Libre ya la recibió.')
        : !programada ? 'Ya salió: está en camino a Full.'
        : (resto ? `Podés modificarla hasta el ${escapeHtml(lim)} (faltan ${escapeHtml(resto)}).`
                 : `Ya no se puede cambiar: cerró el ${escapeHtml(lim)}.`);
    const prods = c.productos || [];
    const filas = prods.map(p => `<tr><td>${escapeHtml(p.titulo)}</td><td class="pc-sku-inline">${escapeHtml(p.sku)}</td><td class="pc-num">${escapeHtml(p.unidades)} u.</td></tr>`).join('');
    const detalle = prods.length
        ? `<details class="pc-detalle"><summary>Ver los ${prods.length} productos</summary><table class="pc-table"><tbody>${filas}</tbody></table></details>` : '';
    const vencida = fechaRetiroVencida(c);
    const aviso = vencida
        ? `<div class="pc-cmp-aviso" style="width:100%;">La fecha de retiro (${escapeHtml(formatearFechaCorta(c.fecha_retiro))}) ya pasó y la colecta sigue sin retirarse. ¿Te equivocaste de fecha? <button type="button" class="btn btn-sm" onclick="abrirCorregirFechaColecta(${Number(c.id)})">Corregir fecha</button></div>` : '';
    const boton = (resto && Number(c.id) > 0)
        ? `<button type="button" class="btn btn-sm" onclick="abrirModalEditarEnvio(${Number(c.id)})">Editar colecta</button>`
        : '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirHistorialColectas()">Ver detalle</button>';
    return `<div class="pc-banner ${clase} ${claseColorColecta(c)}" id="colecta-${Number(c.id)}">
        <span class="pc-banner-icon">${iconoSvg('camion', 24).replace('margin-right: 4px;', '')}</span>
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">Colecta del ${escapeHtml(nombreDiaColecta(c.fecha_retiro))} <span class="pc-sku-inline">${escapeHtml(c.codigo)}</span></div>
            <div class="pc-banner-sub">${pluralizar(prods.length, 'producto', 'productos')}, ${Number(c.total_unidades || 0).toLocaleString('es-AR')} unidades. ${estado}${recibida ? '' : ` Entra a Full el ${escapeHtml(nombreDiaColecta(c.fecha_ingreso))} (fecha estimada).`}${c.de_ml ? '' : ' Falta cargarla en Mercado Libre.'}</div>
            ${pasosColecta(c.codigo, c.etapa)}
        </div>
        ${aviso}
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${boton}${botonesMlColecta(c.id, c.codigo, c.cuenta_ml)}</div>
        ${detalle}
        ${htmlComparativaColecta(c)}
        ${htmlProyeccionColecta(c)}
    </div>`;
}

// ── Colectas recibidas (último mes) ──────────────────────────────────────────────
// Las que Mercado Libre ya recibió salen de la lista de vigentes y quedan acá, plegadas. Las de más de un mes se bajan a un
// archivo de la PC y se borran de la base (botón de abajo).
function htmlColectasRecibidas() {
    const lista = colectasRecibidasData || [];
    const filas = lista.map(function (c) {
        const prods = c.productos || [];
        const detalle = prods.length
            ? '<details class="pc-detalle"><summary>Ver los ' + prods.length + ' productos</summary><table class="pc-table"><tbody>' +
              prods.map(p => '<tr><td>' + escapeHtml(p.titulo) + '</td><td class="pc-sku-inline">' + escapeHtml(p.sku) + '</td><td class="pc-num">' + escapeHtml(p.unidades) + ' u.</td></tr>').join('') +
              '</tbody></table></details>' : '';
        return '<div class="pc-recibida"><div class="pc-recibida-top"><b>' + escapeHtml(numeroColecta(c)) + '</b>' +
            '<span>Retiro ' + escapeHtml(formatearFechaCorta(c.fecha_retiro)) + '</span>' +
            '<span>' + pluralizar(prods.length, 'producto', 'productos') + ', ' + Number(c.total_unidades || 0).toLocaleString('es-AR') + ' u.</span></div>' + detalle + '</div>';
    }).join('');
    return '<details class="pc-recibidas"><summary>Colectas recibidas del último mes <b>' + lista.length + '</b></summary>' +
        (filas || '<div class="pc-vacio">Todavía no hay colectas recibidas en el último mes.</div>') +
        '<div class="pc-recibidas-pie"><button type="button" class="btn btn-secondary btn-sm" onclick="archivarRecibidasViejas()">Guardar en mi PC y borrar las de más de un mes</button></div></details>';
}

function colectaAbiertaVigente() {
    return (colectasData || []).find(c => c.abierta) || null;
}

function tarjetaColecta(enColecta) {
    if (!proximaColecta && enColecta.length === 0) return '';
    const resto = proximaColecta ? textoCuentaRegresiva(proximaColecta.limite_edicion) : null;
    const ms = proximaColecta ? new Date(proximaColecta.limite_edicion).getTime() - Date.now() : 0;
    const clase = proximaColecta ? (!resto ? 'pc-cerrada' : (ms <= 3600000 ? 'pc-urgente' : '')) : '';
    const unidades = enColecta.reduce((a, it) => a + (it.in_preparation_stock || 0), 0);
    const ingresos = enColecta.map(it => it.fecha_ingreso).filter(Boolean).sort();
    const entra = ingresos.length ? ` Entra a Full el ${escapeHtml(nombreDiaColecta(ingresos[ingresos.length - 1]))}.` : '';
    const titulo = proximaColecta ? `Tu colecta del ${escapeHtml(nombreDiaColecta(proximaColecta.fecha_retiro))}` : 'Tenés una colecta en preparación';
    const codigo = proximaColecta && proximaColecta.codigo ? ` <span class="pc-sku-inline">${escapeHtml(proximaColecta.codigo)}</span>` : '';
    const cuanto = enColecta.length ? `${pluralizar(enColecta.length, 'producto', 'productos')}, ${unidades.toLocaleString('es-AR')} unidades. ` : '';
    let estado = '';
    if (proximaColecta) {
        const lim = textoLimiteEdicion(proximaColecta.limite_edicion);
        estado = resto
            ? `Podés modificarla hasta el ${escapeHtml(lim)} (faltan ${escapeHtml(resto)}).`
            : `Ya no se puede cambiar: cerró el ${escapeHtml(lim)}.`;
    }
    const detalle = enColecta.length
        ? `<details class="pc-detalle"><summary>Ver los ${enColecta.length} productos</summary>${tablaProductosColecta(enColecta)}</details>` : '';
    const idColecta = proximaColecta && Number(proximaColecta.id) > 0 ? Number(proximaColecta.id) : 0;
    const codColecta = proximaColecta && proximaColecta.codigo ? proximaColecta.codigo : '';
    const botonColecta = (resto && idColecta)
        ? `<button type="button" class="btn btn-sm" onclick="abrirModalEditarEnvio(${idColecta})">Editar colecta</button>`
        : '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirHistorialColectas()">Ver detalle</button>';
    return `<div class="pc-banner ${clase}">
        <span class="pc-banner-icon">${iconoSvg('camion', 24).replace('margin-right: 4px;', '')}</span>
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">${titulo}${codigo}</div>
            <div class="pc-banner-sub">${cuanto}${estado}${entra}</div>
            ${proximaColecta ? pasosColecta(proximaColecta.codigo) : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${botonColecta}${botonesMlColecta(idColecta, codColecta)}</div>
        ${detalle}
    </div>`;
}

// Las flechas de subir/bajar solo aparecen si la página es más larga que la pantalla.
(function () {
    try {
        const nav = document.getElementById('scrollNav');
        if (!nav) return;
        const actualizar = () => { nav.style.display = document.documentElement.scrollHeight > window.innerHeight + 200 ? 'flex' : 'none'; };
        window.addEventListener('resize', actualizar);
        new ResizeObserver(actualizar).observe(document.body);
        actualizar();
    } catch (e) { /* sin página (tests) */ }
})();

// Menú lateral: angosto (solo íconos) o ancho (con nombres). Se acuerda de tu elección.
function alternarSidebar(forzar) {
    const abierto = typeof forzar === 'boolean' ? forzar : !document.body.classList.contains('sb-abierto');
    document.body.classList.toggle('sb-abierto', abierto);
    const b = document.getElementById('sbToggle');
    if (b) b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    try { localStorage.setItem('envioBotFullMenu', abierto ? 'abierto' : 'angosto'); } catch (e) { /* idem */ }
}
(function () {
    const arrancar = () => {
        try {
            let abierto = false;
            try { abierto = localStorage.getItem('envioBotFullMenu') === 'abierto'; } catch (e) { /* idem */ }
            document.body.classList.toggle('sb-abierto', abierto);
            const b = document.getElementById('sbToggle');
            if (b) b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
            // Bloques fijos plegables (ej. resumen y filtros de Productos): siempre arrancan cerrados.
            document.querySelectorAll('details[data-recordar]').forEach(d => {
                d.open = false;   // siempre arrancan cerrados
            });
            // El menú solo existe con sesión: corremos el contenido cuando el panel está a la vista.
            const vista = document.getElementById('viewMainDashboard');
            if (!vista) return;
            const sync = () => document.body.classList.toggle('con-panel', vista.style.display !== 'none');
            new MutationObserver(sync).observe(vista, { attributes: true, attributeFilter: ['style'] });
            sync();
        } catch (e) { /* sin página (tests) */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();

// Pestañas del panel: la página queda corta y cada cosa en su lugar.
const PESTANAS_PANEL = ['resumen', 'colectas', 'productos'];
function mostrarPestana(nombre, guardar) {
    if (PESTANAS_PANEL.indexOf(nombre) === -1) nombre = 'resumen';
    const main = document.querySelector('.main-content');
    if (main) main.dataset.tab = nombre;
    document.querySelectorAll('#tabsPanel .sb-tab').forEach(b => {
        const activa = b.dataset.tab === nombre;
        b.classList.toggle('activa', activa);
        b.setAttribute('aria-selected', activa ? 'true' : 'false');
    });
}
(function () {
    // La app siempre abre en el Resumen (no se recuerda la pestaña de la visita anterior).
    const arrancar = () => { try { mostrarPestana('resumen', false); } catch (e) { /* sin página (tests) */ } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();

// ── Avisos emergentes y colecta automática (borrador) ─────────────────────────────
// La colecta automática no existe en Mercado Libre: es lo que EnvioBot calcula que hay que mandar. Pasa a ser una colecta
// real cuando se arma y ML devuelve el número de operación.
function colectaConItem(it) {
    const sku = String(it && it.sku || '').trim().toUpperCase();
    if (!sku) return null;
    return (colectasData || []).find(c => c.abierta && (c.productos || []).some(p => String(p.sku || '').trim().toUpperCase() === sku)) || null;
}

async function sacarDeColecta(itemId) {
    const it = itemsData.find(x => x.id === itemId);
    const col = it && colectaConItem(it);
    if (!it || !col || !it.exceso_colecta) { showToast('Esa colecta ya no se puede cambiar desde acá.', 'info'); return; }
    cerrarAvisosEmergentes();
    await abrirModalEditarEnvio(col.id);
    if (edicionCerrada) { showToast('Esa colecta ya cerró: no se puede cambiar.', 'error'); return; }
    const sku = String(it.sku || '').trim().toUpperCase();
    const idx = itemsEnEdicion.findIndex(x => String(x.sku || '').trim().toUpperCase() === sku);
    if (idx < 0) { showToast('No encontré ese producto en la colecta.', 'error'); return; }
    const recomendado = it.exceso_colecta.recomendado;
    if (recomendado <= 0) quitarItemDeEdicion(idx);
    else { onCambiarUnidadesEdicion(idx, recomendado); renderizarItemsEdicion(); }
    showToast('Revisá las unidades y apretá Guardar para confirmar.', 'info');
}

// Fecha de retiro de la colecta de hoy que el usuario eligió a mano (AAAA-MM-DD). Vacía = la recomendada.
let retiroHoyElegido = null;
try { retiroHoyElegido = window.localStorage.getItem('enviobot_retiro_hoy') || null; } catch (e) { /* sin almacenamiento */ }
function fijarRetiroHoy(iso) {
    retiroHoyElegido = iso || null;
    olvidarPlan();
    try {
        if (iso) window.localStorage.setItem('enviobot_retiro_hoy', iso); else window.localStorage.removeItem('enviobot_retiro_hoy');
    } catch (e) { /* sin almacenamiento */ }
}

function isoDesdeHoy(hoy, n) {
    return claveDiaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n));
}

// Primera pasada de la colecta de hoy: qué productos no llegan a la colecta siguiente y cuándo conviene retirarla. Las unidades son las de los
// días objetivo; después colectaAutomaticaVirtual las achica a lo que hace falta hasta que entre la siguiente.
function colectaHoyBase() {
    const hoy = new Date(), dem = demoraAcreditacionDias(), colAb = colectaAbiertaVigente();
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const r = calcularIndiceQuiebres(itemsData, colectasEfectivas(), hoy, dem, DIAS_INDICE_QUIEBRES, colAb);
    const filas = r.evitables.concat(r.inevitables).map(f => ({ it: f.it, unidades: unidadesParaObjetivo(f), conTiempo: false, quiebre: f.primerQuiebre }));
    const viaje = it => (Number(it.transit_delay_days) || 0) + dem;
    // Día (desde hoy) en que sale esta colecta: la abierta, o la más tarde que todavía salva al primero que se queda sin stock (nunca antes de lo posible).
    // Si el usuario eligió otra fecha se respeta (sin bajar del primer retiro posible).
    let retiro = null, recomendado = null, minimo = null;
    if (colAb && colAb.fecha_retiro) {
        retiro = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(colAb.fecha_retiro)));
        recomendado = retiro;
    } else {
        const conQ = filas.filter(f => f.quiebre !== null && f.quiebre !== undefined);
        if (conQ.length) {
            const primero = conQ.reduce((a, b) => (b.quiebre < a.quiebre ? b : a));
            minimo = Math.max(0, primerDiaPosibleDeIngreso(primero.it, hoy, dem, null) - viaje(primero.it));
            recomendado = Math.max(minimo, primero.quiebre - viaje(primero.it));
            retiro = recomendado;
            let fijo = retiroHoyElegido;
            if (fijo && fijo < claveDiaLocal(hoy0)) fijo = null;          // una fecha que ya pasó vuelve a la recomendada
            if (fijo) retiro = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(fijo)));
        }
    }
    // Lo que tenga que salir a menos de una semana de esta colecta (DIAS_SEPARACION_COLECTAS) viaja junto: armar otra a los pocos días es absurdo.
    if (retiro !== null) {
        r.hay_tiempo.forEach(f => {
            if (colectaYaCubreObjetivo(f.it) || f.primerQuiebre === null) return;
            const necesita = f.primerQuiebre - viaje(f.it);
            if (necesita >= retiro + DIAS_SEPARACION_COLECTAS) return;
            const sug = Math.round(Number(f.it.sugerido_al_ingreso) || 0);
            const unidades = sug > 0 ? sug : Math.ceil((Number(f.proy && f.proy.vpd) || 0) * (Number(f.it.target_stock_days) || 0));
            if (unidades > 0) filas.push({ it: f.it, unidades: unidades, conTiempo: true, junto: true, quiebre: f.primerQuiebre, saleHasta: necesita });
        });
    }
    const quebran = retiro === null ? [] : filas.filter(f => f.quiebre !== null && f.quiebre !== undefined && f.quiebre < retiro + viaje(f.it));
    filas.sort((a, b) => (a.quiebre === null || a.quiebre === undefined ? 999 : a.quiebre) - (b.quiebre === null || b.quiebre === undefined ? 999 : b.quiebre));
    return { filas: filas, productos: filas.length, unidades: filas.reduce((a, f) => a + f.unidades, 0), paraHoy: filas.filter(f => !f.junto).length, hoy: hoy, retiro: retiro,
             recomendado: recomendado, minimo: minimo, real: !!(colAb && colAb.fecha_retiro), quebran: quebran,
             retiroISO: retiro === null ? null : isoDesdeHoy(hoy, retiro), recomendadoISO: recomendado === null ? null : isoDesdeHoy(hoy, recomendado),
             minimoISO: minimo === null ? null : isoDesdeHoy(hoy, minimo), movida: retiro !== null && recomendado !== null && retiro !== recomendado };
}

// La colecta de hoy ya sabe cuándo sale la siguiente: lleva lo justo para que cada producto llegue sin quedarse sin stock hasta que entre la otra
// (lo que falta para los días objetivo va en la siguiente). Si la siguiente se aleja, esta suma productos y unidades; si se acerca, se achica.
function ajustarHoyPorSiguiente(base, ctx) {
    const filas = [];
    const enBase = {};
    base.filas.forEach(f => { enBase[f.it.id] = f; });
    const llegadaAbierta = base.real && ctx.colAb && ctx.colAb.fecha_ingreso
        ? Math.max(0, diasEntreFechas(ctx.hoy0, parsearFechaLocal(ctx.colAb.fecha_ingreso))) + ctx.dem : null;
    (itemsData || []).forEach(it => {
        if (it.pausado || colectaYaCubreObjetivo(it)) return;      // si el servidor dice que lo cargado ya lo cubre, no se pide nada
        const proy = proyeccionProducto(it, ctx.colectas, base.hoy, ctx.dem);
        if (!proy) return;
        const viaje = (Number(it.transit_delay_days) || 0) + ctx.dem;
        const n = proy.puntos.length - 1;
        // Si la colecta de hoy es una ya armada, entra cuando dice su fecha de ingreso (no retiro + flete): los días antes de que entre
        // no se arreglan sumándole unidades, porque viajan en el mismo camión.
        const a1 = Math.min(n, llegadaAbierta !== null ? llegadaAbierta : base.retiro + viaje), a2 = Math.min(n, ctx.retiro + viaje);
        let q = null;
        for (let t = 0; t <= n; t++) { if (proy.puntos[t].stock < proy.vpd - 0.0001) { q = t; break; } }
        let stock = proy.puntos[a1].stock;          // al entrar esta colecta, con lo que ya viaja (sin bajar de cero)
        let u = 0;
        for (let t = a1; t < a2; t++) {
            if (t > a1) stock = stock - proy.vpd + (proy.puntos[t].stock - proy.puntos[t].antes);
            u = Math.max(u, proy.vpd - stock);
        }
        u = Math.ceil(u - 0.0001);
        if (u <= 0) return;
        const b = enBase[it.id];
        filas.push({ it: it, unidades: u, conTiempo: false, junto: !(b && !b.junto), quiebre: q, cubreHasta: a2 });
    });
    filas.sort((a, b) => (a.quiebre === null ? 999 : a.quiebre) - (b.quiebre === null ? 999 : b.quiebre));
    return Object.assign({}, base, { filas: filas, productos: filas.length, unidades: filas.reduce((a, f) => a + f.unidades, 0), paraHoy: filas.filter(f => !f.junto).length,
                                     retiro2: ctx.retiro, retiro2ISO: isoDesdeHoy(base.hoy, ctx.retiro) });
}

// Cambios a mano en las colectas borrador (pedido de Guillermo, 2026-11-30): se editan las unidades y se agregan o sacan productos en el
// detalle de cada tarjeta, sin la ventana "Armar colecta". Valen mientras la página siga abierta y entran en el plan: si la de hoy lleva
// más o menos, la siguiente se recalcula sobre eso.
let ajustesBorrador = { hoy: { u: {}, extra: [] }, siguiente: { u: {}, extra: [] } };
function hayAjustesBorrador(cual) {
    const a = ajustesBorrador[cual];
    return Object.keys(a.u).length > 0 || a.extra.length > 0;
}
function aplicarAjustesBorrador(cual, v) {
    if (!v) return v;
    const a = ajustesBorrador[cual];
    if (!Object.keys(a.u).length && !a.extra.length) return v;
    const filas = v.filas.map(f => a.u[f.it.id] !== undefined ? Object.assign({}, f, { unidades: a.u[f.it.id], calculado: f.unidades, aMano: true }) : f);
    a.extra.forEach(id => {
        if (filas.some(f => f.it.id === id)) return;
        const it = (itemsData || []).find(x => x.id === id);
        if (it) filas.push({ it: it, unidades: a.u[id] !== undefined ? a.u[id] : 1, quiebre: null, agregado: true, aMano: true, calculado: 0 });
    });
    const vivas = filas.filter(f => f.unidades > 0);
    return Object.assign({}, v, { filas: vivas, productos: vivas.length, unidades: vivas.reduce((x, f) => x + f.unidades, 0) });
}

// Lo prometido se sostiene (pedido de Guillermo, 2026-12-01): si ayer el plan dijo "con 7 lentejas alcanza", hoy no puede pedir 4 más
// salvo que de verdad se venda más. Por eso, con la colecta ya armada, lo que falta se mide con lo que el producto vende en promedio
// (vpd_base) y no con el ritmo con margen: el margen ya se puso al armarla, y el margen puede saltar de un día para otro por una sola
// venta (caso real: Mix Power y Lentejas, 2026-12-01). La fecha de la colecta siguiente sigue saliendo del plan de siempre.
let enRitmoPromedio = false;
function conRitmoPromedio(fn) {
    if (enRitmoPromedio) return fn();
    const orig = itemsData;
    const porId = {};
    (orig || []).forEach(it => { porId[it.id] = it; });
    enRitmoPromedio = true;
    itemsData = (orig || []).map(it => Number(it.vpd_base) > 0 && Number(it.vpd_base) < Number(it.vpd) ? Object.assign({}, it, { vpd: Number(it.vpd_base) }) : it);
    let v;
    try { v = fn(); } finally { itemsData = orig; enRitmoPromedio = false; }
    // Las filas vuelven con los productos de siempre (no las copias).
    if (v && v.filas) v.filas.forEach(f => { if (f.it && porId[f.it.id]) f.it = porId[f.it.id]; });
    if (v && v.quebran) v.quebran.forEach(f => { if (f.it && porId[f.it.id]) f.it = porId[f.it.id]; });
    return v;
}

function colectaAutomaticaVirtual(retiro2ISO) {
    const colAbierta = colectaAbiertaVigente();
    if (!enRitmoPromedio && colAbierta && colAbierta.fecha_retiro) {
        let fecha = retiro2ISO;
        if (!fecha) {
            try {
                const b = colectaHoyBase();
                const c = b.retiro === null ? null : contextoSiguiente(b);
                if (c) fecha = isoDesdeHoy(c.hoy, c.retiro);
            } catch (e) { fecha = retiro2ISO; }
        }
        return conRitmoPromedio(() => colectaAutomaticaVirtual(fecha));
    }
    const base = colectaHoyBase();
    let ctx = null;
    try { ctx = base.retiro === null ? null : contextoSiguiente(base, retiro2ISO); } catch (e) { ctx = null; }
    const v = ctx ? ajustarHoyPorSiguiente(base, ctx) : base;
    return base.real ? v : aplicarAjustesBorrador('hoy', v);
}

// Primer día (desde hoy) en que entraría mercadería de una colecta nueva armada hoy: preparar + flete + acreditación (la mediana de los productos).
function primerDiaNuevaColecta() {
    const hoy = new Date(), dem = demoraAcreditacionDias();
    const dias = (itemsData || []).filter(it => !it.pausado && Number(it.vpd) > 0).map(it => primerDiaPosibleDeIngreso(it, hoy, dem, null)).sort((a, b) => a - b);
    return dias.length ? dias[Math.floor(dias.length / 2)] : 0;
}

// Planilla de Excel directo desde una tarjeta de la colecta automática, sin armar ni guardar nada: se baja, se sube a Mercado Libre y listo.
async function planillaDeTarjeta(cual) {
    let v;
    try { v = cual === 'siguiente' ? colectaSiguienteVirtual() : colectaAutomaticaVirtual(); } catch (e) { v = null; }
    if (!v || !v.filas.length) { showToast('No hay productos para armar la planilla.', 'error'); return; }
    const r = await descargarPlanillaML(v.filas.map(f => ({ it: f.it, unidades: f.unidades })), cual === 'siguiente' ? 'siguiente' : '');
    if (r.ok) showToast(`Se bajó ${r.nombre}: ${r.productos} productos, ${r.unidades} unidades. En Mercado Libre elegí Planificar desde Excel y adjuntala. No se guardó nada acá.`, 'success', 14000);
}

// Clic derecho sobre la tarjeta: abre el cartelito con la explicación. Se cierra con cualquier clic, con Escape o al volver a tocar la tarjeta con el botón derecho.
function abrirAyudaTarjeta(ev, el) {
    ev.preventDefault();
    const abierta = el.classList.contains('ayuda-abierta');
    document.querySelectorAll('.pc-colecta-resumen.ayuda-abierta').forEach(x => x.classList.remove('ayuda-abierta'));
    if (abierta) return false;
    el.classList.add('ayuda-abierta');
    const cerrar = () => { el.classList.remove('ayuda-abierta'); document.removeEventListener('click', cerrar, true); document.removeEventListener('keydown', cerrarTecla, true); };
    const cerrarTecla = e => { if (e.key === 'Escape') cerrar(); };
    setTimeout(() => { document.addEventListener('click', cerrar, true); document.addEventListener('keydown', cerrarTecla, true); }, 0);
    return false;
}

// Fecha de retiro editable: cambiarla reajusta las dos colectas (la de hoy lleva lo que hace falta hasta que entre la siguiente).
function campoRetiro(cual, iso, minISO, texto) {
    if (!iso) return escapeHtml(texto);
    const partes = iso.split('-');
    const num = (tipo, valor, ancho) => `<span class="pc-spin" title="${tipo === 'd' ? 'Día' : tipo === 'm' ? 'Mes' : 'Año'}"><span class="pc-spin-num" style="min-width:${ancho}ch">${valor}</span><span class="pc-spin-flechas"><button type="button" class="pc-spin-arriba" aria-label="Subir" onclick="moverRetiro('${cual}', '${tipo}', 1)"></button><button type="button" class="pc-spin-abajo" aria-label="Bajar" onclick="moverRetiro('${cual}', '${tipo}', -1)"></button></span></span>`;
    return `<span class="pc-fecha-spin" title="Cambiá el día, el mes o el año con las flechas: los productos y las unidades de las dos colectas se reajustan solos" aria-label="Fecha prevista de retiro">${num('d', partes[2], 2)}<span class="pc-spin-sep">/</span>${num('m', partes[1], 2)}<span class="pc-spin-sep">/</span>${num('a', partes[0], 4)}</span>`;
}

// Mueve un número de la fecha (día, mes o año) y vuelve a calcular. Al pasar del último día del mes, cambia de mes (y al revés).
function moverRetiro(cual, tipo, delta) {
    let v = null;
    try { v = cual === 'hoy' ? colectaHoyBase() : colectaSiguienteVirtual(); } catch (e) { v = null; }
    if (!v || !v.retiroISO) return;
    const p = v.retiroISO.split('-').map(Number);
    let d;
    if (tipo === 'd') d = new Date(p[0], p[1] - 1, p[2] + delta);
    else if (tipo === 'm') {
        d = new Date(p[0], p[1] - 1 + delta, 1);
        d.setDate(Math.min(p[2], new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    } else {
        d = new Date(p[0] + delta, p[1] - 1, 1);
        d.setDate(Math.min(p[2], new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
    let iso = claveDiaLocal(d);
    const hoyISO = claveDiaLocal(new Date());
    if (iso < hoyISO) iso = hoyISO;
    cambiarRetiroColecta(cual, iso, true);
}

function restablecerRetiroHoy() {
    fijarRetiroHoy(null);
    renderizarPanelColecta();
}

function cambiarRetiroColecta(cual, valor, silencioso) {
    let v = null;
    try { v = cual === 'hoy' ? colectaHoyBase() : colectaSiguienteVirtual(); } catch (e) { v = null; }
    if (!v) return;
    const nueva = !valor || valor === v.recomendadoISO ? null : valor;
    if (cual === 'hoy') fijarRetiroHoy(nueva); else fijarRetiroAutomatica(nueva);
    renderizarPanelColecta();
    if (!silencioso) showToast(nueva ? 'Retiro movido al ' + nombreDiaColecta(valor) + '. Los productos y las unidades de las dos colectas se reajustaron.' : 'Volvió a la fecha recomendada.', 'success', 6000);
}

// Unidades de una fila de borrador: número editable y botón para sacarla.
function celdaUnidadesBorrador(cual, f) {
    const id = Number(f.it.id);
    return `<td class="pc-num pc-u-celda"><input type="number" min="0" step="1" class="pc-u-input" value="${Math.round(f.unidades)}" aria-label="Unidades a mandar" onchange="cambiarUnidadesBorrador('${cual}', ${id}, this.value)" onkeydown="if (event.key === 'Enter') this.blur()"> u.` +
        `<button type="button" class="pc-u-quitar" title="Sacar de esta colecta" aria-label="Sacar de esta colecta" onclick="cambiarUnidadesBorrador('${cual}', ${id}, 0)">&times;</button>` +
        (f.aMano && !f.agregado && f.calculado !== undefined && f.calculado !== f.unidades ? `<div class="pc-u-calc">calculado: ${Math.round(f.calculado)} u.</div>` : '') + '</td>';
}

function cambiarUnidadesBorrador(cual, id, valor) {
    const n = Math.max(0, Math.round(Number(valor) || 0));
    ajustesBorrador[cual].u[id] = n;
    olvidarPlan();
    renderizarPanelColecta();
}

function deshacerAjustesBorrador(cual) {
    ajustesBorrador[cual] = { u: {}, extra: [] };
    olvidarPlan();
    renderizarPanelColecta();
}

// Agregar un artículo que el plan no puso: se busca por nombre o SKU entre los productos de la cuenta.
function filaAgregarArticulo(cual, filas) {
    const dentro = new Set(filas.map(f => f.it.id));
    const opciones = (itemsData || []).filter(it => !it.pausado && !dentro.has(it.id))
        .map(it => `<option value="${escapeHtml((it.title || '') + ' · ' + (it.sku || ''))}"></option>`).join('');
    return `<div class="pc-agregar-art"><input type="text" id="pcAgregar-${cual}" list="pcLista-${cual}" placeholder="Agregar artículo: escribí el nombre o el SKU" onkeydown="if (event.key === 'Enter') agregarArticuloBorrador('${cual}')">` +
        `<button type="button" class="btn btn-secondary btn-sm" onclick="agregarArticuloBorrador('${cual}')">Agregar</button><datalist id="pcLista-${cual}">${opciones}</datalist>` +
        (hayAjustesBorrador(cual) ? `<button type="button" class="btn btn-secondary btn-sm" onclick="deshacerAjustesBorrador('${cual}')" title="Vuelve a lo que calcula el plan">Deshacer cambios a mano</button>` : '') +
        `<button type="button" class="btn btn-sm pc-subir-ml" onclick="subirBorradorAML('${cual}')" title="Abre Mercado Libre y baja la planilla con estos productos y unidades">Subir a Mercado Libre</button></div>`;
}

function agregarArticuloBorrador(cual) {
    const campo = document.getElementById('pcAgregar-' + cual);
    const texto = String(campo && campo.value || '').trim().toLowerCase();
    if (!texto) return;
    const lista = (itemsData || []).filter(it => !it.pausado);
    const it = lista.find(x => ((x.title || '') + ' · ' + (x.sku || '')).toLowerCase() === texto)
        || lista.find(x => String(x.sku || '').toLowerCase() === texto)
        || lista.find(x => String(x.title || '').toLowerCase().includes(texto) || String(x.sku || '').toLowerCase().includes(texto));
    if (!it) { showToast('No encontré ese artículo. Escribí parte del nombre o el SKU y elegilo de la lista.', 'error', 6000); return; }
    const a = ajustesBorrador[cual];
    if (!a.extra.includes(it.id)) a.extra.push(it.id);
    if (!(a.u[it.id] > 0)) a.u[it.id] = Math.max(1, Math.round(Number(it.sugerido_al_ingreso) || 0) || Math.ceil((Number(it.vpd) || 0) * (Number(it.target_stock_days) || 15)) || 1);
    olvidarPlan();
    renderizarPanelColecta();
    showToast('Se agregó ' + (it.title || it.sku) + ' con ' + a.u[it.id] + ' u. Cambialas si querés.', 'success', 5000);
}

// Subir a Mercado Libre desde la tarjeta: abre la pantalla de ML y baja la planilla con lo que muestra la tarjeta (con los cambios a mano).
async function subirBorradorAML(cual) {
    let v;
    try { v = cual === 'siguiente' ? colectaSiguienteVirtual() : colectaAutomaticaVirtual(); } catch (e) { v = null; }
    if (!v || !v.filas.length) { showToast('No hay productos para subir.', 'error'); return; }
    const pestana = abrirURLML(URL_ML_SUBIR_PLANILLA, cuentaMLDeItems(v.filas.map(f => f.it)));
    const r = await descargarPlanillaML(v.filas.map(f => ({ it: f.it, unidades: f.unidades })), cual === 'siguiente' ? 'siguiente' : '');
    if (r.ok) showToast(`Se bajó ${r.nombre} (${r.productos} productos, ${r.unidades} u.). ${pestana ? 'Se abrió Mercado Libre en otra pestaña' : 'Abrí Mercado Libre'}: tocá "Adjuntá la planilla" y elegí ese archivo de tus Descargas.`, 'success', 15000);
}

// Tarjeta resumida de una colecta automática: título, tres datos (retiro previsto, productos, unidades), botones y el detalle plegado.
// Toda la explicación va en un cartelito que se abre al pasar el mouse (o al tocar el signo ?).
function tarjetaResumenColecta(o) {
    const dato = (rotulo, valor) => `<div class="pc-resumen-dato"><div class="pc-resumen-rotulo">${escapeHtml(rotulo)}</div><div class="pc-resumen-valor">${valor}</div></div>`;
    return `<div class="pc-banner pc-colecta-resumen" id="${o.id}" data-ayuda-tarjeta="${escapeHtml(o.ayuda)}" oncontextmenu="return abrirAyudaTarjeta(event, this)"><span class="pc-banner-icon">${iconoSvg('paquete', 24).replace('margin-right: 4px;', '')}</span>
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">${escapeHtml(o.titulo)} <span class="pc-info pc-ayuda pc-ayuda-larga" tabindex="0" role="button" aria-label="Cómo se calcula esta colecta" data-ayuda="${escapeHtml(o.ayuda)}">?</span></div>
            <div class="pc-resumen-datos">${dato('Fecha prevista de retiro', o.retiroHtml || escapeHtml(o.retiro))}${dato('Productos', escapeHtml(o.productos))}${dato('Unidades', escapeHtml(o.unidades))}</div>
            ${o.aviso || ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${o.botones}</div>
        <details class="pc-detalle" data-sec="${escapeHtml(o.seccion)}" ${seccionesAbiertasSesion[o.seccion] ? 'open' : ''} ontoggle="recordarSeccion(this)"><summary class="pc-detalle-boton">Ver el detalle</summary>
            <table class="pc-table"><thead><tr><th>Producto</th><th class="pc-num">Unidades</th><th>Por qué</th></tr></thead><tbody>${o.filas}</tbody></table>${o.pie || ''}</details>
    </div>`;
}

// La colecta automática a la vista: qué mandar, cuánto y por qué. "Armar" abre el armado con ESTA misma lista.
function tarjetaColectaHoy() {
    let v;
    try { v = colectaAutomaticaVirtual(); } catch (e) { return ''; }
    if (!v.productos) return '';
    const nf = n => Math.round(n).toLocaleString('es-AR');
    const filas = v.filas.map(f => {
        const sinStock = f.quiebre !== null && f.quiebre !== undefined ? 'Sin stock el ' + escapeHtml(fechaDeProyeccion(f.quiebre, v.hoy)) + '. ' : '';
        const tiempo = f.junto ? 'Tiene tiempo, pero no llega a esperar la colecta siguiente. ' : '';
        const cubre = f.cubreHasta !== undefined ? 'Cubre hasta el ' + escapeHtml(fechaDeProyeccion(f.cubreHasta, v.hoy)) + ' (cuando entra la siguiente)' : 'Cubre ' + escapeHtml(f.it.target_stock_days) + ' días de objetivo';
        const celda = colectaAbiertaVigente() ? `<td class="pc-num"><b>${nf(f.unidades)} u.</b></td>` : celdaUnidadesBorrador('hoy', f);
        return `<tr><td>${nombreItemPanel(f.it)}</td>${celda}<td>${f.agregado ? 'Agregado a mano.' : sinStock + tiempo + cubre}</td></tr>`;
    }).join('');
    // Retiro recomendado: la colecta es una sola, así que la fecha la manda el PRIMER producto que se queda sin stock. Tiene que
    // entrar a Full a más tardar ese día; retirarla antes de lo necesario inmoviliza stock de más. Si ya no llega a tiempo, lo más rápido posible.
    const colAb = colectaAbiertaVigente();
    const dem = demoraAcreditacionDias();
    const conQuiebre = v.filas.filter(f => f.quiebre !== null && f.quiebre !== undefined);
    const primero = conQuiebre.length ? conQuiebre.reduce((a, b) => (b.quiebre < a.quiebre ? b : a)) : null;
    const nomPrimero = primero ? (primero.it.title || primero.it.sku) : '';
    const fechaPrimero = primero ? fechaDeProyeccion(primero.quiebre, v.hoy) : '';
    const dias = n => n + (n === 1 ? ' día' : ' días');
    let recomendacion, botonColectaAutomatica;
    if (colAb) {
        const hoy0 = new Date(v.hoy.getFullYear(), v.hoy.getMonth(), v.hoy.getDate());
        const diaAbierta = Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(colAb.fecha_ingreso))) + dem;
        const base = `Retiro recomendado: la colecta ${numeroColecta(colAb)}, que retira el ${formatearFechaCorta(colAb.fecha_retiro)} y entra a Full el ${formatearFechaCorta(colAb.fecha_ingreso)}; se puede editar hasta el ${textoLimiteEdicion(colAb.limite_edicion)}.`;
        let porque = '';
        if (primero) {
            porque = diaAbierta <= primero.quiebre
                ? ` Llega a tiempo: el primero en quedarse sin stock es ${nomPrimero} (${fechaPrimero}).`
                : ` Es la más rápida, pero ${nomPrimero} se queda sin stock el ${fechaPrimero} y la colecta entra ${dias(diaAbierta - primero.quiebre)} después. Una colecta nueva entraría el ${fechaDeProyeccion(primerDiaNuevaColecta(), v.hoy)}.`;
        }
        recomendacion = base + porque;
        botonColectaAutomatica = `<button type="button" class="btn btn-sm" onclick="sumarAutomaticaAColectaAbierta()">Sumar a la colecta ${escapeHtml(numeroColecta(colAb))}</button>` +
            (urlUnidadesMl(colAb.shipment_code || colAb.codigo) ? `<button type="button" class="btn btn-secondary btn-sm" onclick="agregarEnMercadoLibre(${Number(colAb.id)})">Agregar en Mercado Libre</button>` : '');
    } else {
        const it0 = (primero || v.filas[0] || {}).it || {};
        const viaje = (Number(it0.transit_delay_days) || 0) + dem;                 // retiro -> entra a Full
        const masRapido = primerDiaPosibleDeIngreso(it0, v.hoy, dem, null) - viaje;  // primer retiro posible (días desde hoy)
        let texto;
        if (primero && primero.quiebre - viaje >= masRapido) {
            const retiro = primero.quiebre - viaje;
            texto = `No hay colecta abierta. Para que ${nomPrimero} (el primero en quedarse sin stock, ${fechaPrimero}) no quiebre, retirala como máximo el ${fechaDeProyeccion(retiro, v.hoy)}; queda en venta el ${fechaDeProyeccion(primero.quiebre, v.hoy)} (con ${dem} ${dem === 1 ? 'día' : 'días'} de acreditación). Antes de esa fecha inmovilizás stock de más.`;
        } else if (primero) {
            texto = `No hay colecta abierta. ${nomPrimero} se queda sin stock el ${fechaPrimero} y lo más rápido que puede entrar mercadería es el ${fechaDeProyeccion(masRapido + viaje, v.hoy)} (${dias(masRapido + viaje - primero.quiebre)} después). Retiro lo antes posible: ${fechaDeProyeccion(masRapido, v.hoy)}.`;
        } else {
            texto = `No hay colecta abierta. El primer retiro posible es el ${fechaDeProyeccion(masRapido, v.hoy)} y queda en venta el ${fechaDeProyeccion(masRapido + viaje, v.hoy)}.`;
        }
        recomendacion = texto;
        botonColectaAutomatica = '';   // "Subir a Mercado Libre" va dentro de "Ver el detalle", junto a la lista que se sube
    }
    const retiroTxt = colAb ? formatearFechaCorta(colAb.fecha_retiro) : (v.retiro !== null && v.retiro !== undefined ? fechaDeProyeccion(v.retiro, v.hoy) : '-');
    const fh = d => fechaDeProyeccion(d, v.hoy);
    const avisoHoy = (!colAb && v.movida)
        ? `<div class="pc-banner-sub pc-cmp-aviso">Movida a mano: la fecha recomendada era el ${escapeHtml(fh(v.recomendado))}. ${v.quebran.length ? escapeHtml(pluralizar(v.quebran.length, 'producto se queda', 'productos se quedan')) + ' sin stock antes de que entre: ' + escapeHtml(v.quebran.slice(0, 5).map(c => c.it.title).join(', ')) + (v.quebran.length > 5 ? ' y ' + (v.quebran.length - 5) + ' más' : '') + '.' : 'Con esa fecha ningún producto se queda sin stock.'} <button type="button" class="btn btn-secondary btn-sm" onclick="restablecerRetiroHoy()">Volver a la fecha recomendada</button></div>`
        : '';
    const ayuda = recomendacion + '\n\n' + (v.retiro2 !== undefined
        ? 'Lleva solo lo necesario para que cada producto aguante hasta que entre la colecta siguiente (retiro el ' + fh(v.retiro2) + '); lo que falta para tus días de stock objetivo (Configuración) va en esa. Podés cambiar la fecha de retiro de cualquiera de las dos y los productos y las unidades de las dos se reajustan solos: si alejás la siguiente, esta suma lo que haga falta. '
        : 'Solo entran los productos que no aguantan hasta la próxima colecta; cada uno va con las unidades para llegar a sus días de stock objetivo (Configuración). ') +
        (colAb ? 'La colecta ya está en Mercado Libre: sumalos acá y te dejo la hoja con lo que hay que cambiar allá (Mercado Libre no se modifica solo).' : 'Todavía no existe en Mercado Libre: cuando la armes y ML te dé el número de operación, pasa a ser una colecta real.');
    return tarjetaResumenColecta({
        id: 'colectaAutomaticaTarjeta', seccion: 'Productos de la colecta automática', filas: filas, ayuda: ayuda,
        titulo: colAb ? 'Agregar a la colecta ' + numeroColecta(colAb) + ' del ' + formatearFechaCorta(colAb.fecha_retiro) : 'Colecta automática (borrador)',
        retiro: retiroTxt, retiroHtml: colAb ? '' : campoRetiro('hoy', v.retiroISO, v.minimoISO, retiroTxt), aviso: avisoHoy, pie: colAb ? '' : filaAgregarArticulo('hoy', v.filas), productos: String(v.productos), unidades: nf(v.unidades),
        botones: `${botonColectaAutomatica}${colAb ? '' : `<button type="button" class="btn btn-secondary btn-sm" onclick="planillaDeTarjeta('hoy')" title="Baja el Excel para subir a Mercado Libre; no guarda nada">Descargar planilla Excel</button>`}`
    });
}

// La colecta siguiente: después de la de hoy (la abierta o la que armes ahora), cuándo conviene retirar la próxima y qué lleva para que NINGÚN producto
// se quede sin stock hasta la colecta que sigue (a los días de objetivo). Se retira lo más tarde posible: la manda el primer producto que quiebra
// y que la colecta de hoy no resuelve, pero nunca antes de DIAS_MIN_ENTRE_COLECTAS después de la de hoy. Cada producto lleva las unidades que lo
// dejan con sus días de objetivo cuando esta colecta entra a Full, contando lo que ya viaja en las colectas cargadas.
// Fecha de retiro que el usuario eligió arrastrando la colecta automática en el calendario (AAAA-MM-DD). Vacía = la recomendada.
let retiroAutomaticaElegido = null;
try { retiroAutomaticaElegido = window.localStorage.getItem('enviobot_retiro_automatica') || null; } catch (e) { /* sin almacenamiento */ }
function fijarRetiroAutomatica(iso) {
    retiroAutomaticaElegido = iso || null;
    olvidarPlan();
    try {
        if (iso) window.localStorage.setItem('enviobot_retiro_automatica', iso); else window.localStorage.removeItem('enviobot_retiro_automatica');
    } catch (e) { /* sin almacenamiento */ }
}
function restablecerRetiroAutomatica() {
    fijarRetiroAutomatica(null);
    renderizarPanelColecta();
}

// Primera pasada de la colecta siguiente (sobre la lista de hoy con los días objetivo): cuándo conviene retirarla y qué producto manda la fecha.
function contextoSiguiente(base, retiroISO) {
    const hoy = base.hoy, dem = demoraAcreditacionDias(), colAb = colectaAbiertaVigente();
    const hoy0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const colectas = colectasEfectivas();
    // Con una colecta abierta (ya armada), la fecha de la siguiente sale de lo que esa colecta YA lleva: no se supone que se le suman
    // los días objetivo completos. Si se suponía eso, la siguiente quedaba más lejos y el plan pedía sumar a la abierta para llegar
    // (caso real 2026-11-30: colecta del 04/12 armada con el plan y a la noche pedía 13 productos más).
    const filasHoy = base.real ? [] : base.filas.map(f => ({ it: f.it, unidades: f.unidades }));
    const transitoHoy = filasHoy.length ? (Number(filasHoy[0].it.transit_delay_days) || 0) : 0;
    const retiroHoy = base.retiro !== null && base.retiro !== undefined ? base.retiro
        : (colAb && colAb.fecha_retiro ? Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(colAb.fecha_retiro)))
                                       : Math.max(0, primerDiaNuevaColecta() - ((Number((itemsData[0] || {}).transit_delay_days) || 0) + dem)));
    const ingresoHoy = colAb && colAb.fecha_ingreso ? colAb.fecha_ingreso : isoDesdeHoy(hoy, retiroHoy + transitoHoy);
    const colectasConHoy = filasHoy.length
        ? colectas.concat([{ id: -1, codigo: 'AUTOMATICA', estado: 'scheduled', fecha_ingreso: ingresoHoy, productos: filasHoy.map(f => ({ sku: f.it.sku, unidades: f.unidades })) }])
        : colectas;
    const piso = retiroHoy + DIAS_SEPARACION_COLECTAS;
    const conQuiebre = [];
    (itemsData || []).forEach(it => {
        if (it.pausado) return;
        const proy = proyeccionProducto(it, colectasConHoy, hoy, dem);
        if (!proy || !(proy.vpd > 0)) return;
        // Primer día sin stock que ESTA colecta puede evitar: si lo que ya está cargado todavía no entró, el hueco de antes no lo arregla
        // ninguna colecta nueva, así que se mira desde que entra lo cargado.
        let q = null;
        const desde = proy.primeraLlegada !== null ? proy.primeraLlegada : 0;
        for (let t = desde; t < proy.puntos.length; t++) { if (proy.puntos[t].stock < proy.vpd - 0.0001) { q = t; break; } }
        const viaje = (Number(it.transit_delay_days) || 0) + dem;
        // Los que ya se quedan sin stock antes de que entre la colecta de hoy no los salva la siguiente: no mandan la fecha.
        if (q !== null && q >= primerDiaPosibleDeIngreso(it, hoy, dem, colAb)) conQuiebre.push({ it: it, proy: proy, quiebre: q, viaje: viaje });
    });
    if (!conQuiebre.length) return null;
    const primero = conQuiebre.reduce((a, b) => ((b.quiebre - b.viaje) < (a.quiebre - a.viaje) ? b : a));
    const recomendado = Math.max(piso, primero.quiebre - primero.viaje);
    let fijo = retiroISO === undefined ? retiroAutomaticaElegido : retiroISO;
    if (fijo && fijo < claveDiaLocal(hoy0)) fijo = null;                  // una fecha que ya pasó vuelve a la recomendada
    const retiro = fijo ? Math.max(0, diasEntreFechas(hoy0, parsearFechaLocal(fijo))) : recomendado;
    return { hoy: hoy, hoy0: hoy0, dem: dem, colAb: colAb, colectas: colectas, retiroHoy: retiroHoy, ingresoHoy: ingresoHoy, piso: piso, primero: primero,
             conQuiebre: conQuiebre, recomendado: recomendado, retiro: retiro };
}

function colectaSiguienteVirtual(retiroISO) {
    return colectaSiguienteConAjustes(retiroISO);
}

function colectaSiguienteCalculada(retiroISO) {
    const base = colectaHoyBase();
    const ctx = contextoSiguiente(base, retiroISO);
    if (!ctx) return null;
    const hoy = ctx.hoy, dem = ctx.dem, retiro = ctx.retiro, primero = ctx.primero;
    // La lista de hoy ya viene achicada a lo que hace falta hasta que entre ésta; la siguiente se calcula sobre eso: stock al entrar = stock de hoy -
    // ventas hasta que entra (sin bajar de cero) + lo que traen las colectas. Se pide lo que falta para los días objetivo.
    const hoyVirtual = colectaAutomaticaVirtual(retiroISO);
    const colectasConHoy = hoyVirtual.filas.length
        ? ctx.colectas.concat([{ id: -1, codigo: 'AUTOMATICA', estado: 'scheduled', fecha_ingreso: ctx.ingresoHoy, productos: hoyVirtual.filas.map(f => ({ sku: f.it.sku, unidades: f.unidades })) }])
        : ctx.colectas;
    const filas = [];
    const quebran = [];
    (itemsData || []).forEach(it => {
        if (it.pausado) return;
        const proy = proyeccionProducto(it, colectasConHoy, hoy, dem);
        if (!proy || !(proy.vpd > 0)) return;
        const viaje = (Number(it.transit_delay_days) || 0) + dem;
        let q = null;
        const desde = proy.primeraLlegada !== null ? proy.primeraLlegada : 0;
        for (let t = desde; t < proy.puntos.length; t++) { if (proy.puntos[t].stock < proy.vpd - 0.0001) { q = t; break; } }
        if (q !== null && q >= primerDiaPosibleDeIngreso(it, hoy, dem, ctx.colAb) && q < retiro + viaje) quebran.push({ it: it, quiebre: q });
        const llega = retiro + viaje;
        const stock = proy.puntos[Math.min(llega, proy.puntos.length - 1)].stock;
        const obj = Number(it.target_stock_days) || 0;
        const unidades = Math.max(0, Math.round(obj * proy.vpd - stock));
        if (unidades > 0) filas.push({ it: it, unidades: unidades, quiebre: q });
    });
    if (!filas.length) return null;
    filas.sort((a, b) => (a.quiebre === null ? 999 : a.quiebre) - (b.quiebre === null ? 999 : b.quiebre));
    const objs = filas.map(f => Number(f.it.target_stock_days) || 0).sort((a, b) => a - b);
    const transito = primero.viaje - dem;
    const iso = n => isoDesdeHoy(hoy, n);
    return { filas: filas, productos: filas.length, unidades: filas.reduce((a, f) => a + f.unidades, 0), hoy: hoy, retiro: retiro,
             retiroISO: iso(retiro), ingresoISO: iso(retiro + transito), recomendado: ctx.recomendado, recomendadoISO: iso(ctx.recomendado), minimoISO: iso(ctx.retiroHoy + 1),
             movida: retiro !== ctx.recomendado, quebran: quebran,
             entra: retiro + primero.viaje, ingreso: retiro + primero.viaje - dem, primero: primero, tarde: Math.max(0, retiro + primero.viaje - primero.quiebre),
             objetivo: objs[Math.floor(objs.length / 2)] || 15 };
}
// La siguiente con los cambios a mano del usuario (lo que ve la tarjeta y lo que baja la planilla).
function colectaSiguienteConAjustes(retiroISO) {
    return aplicarAjustesBorrador('siguiente', colectaSiguienteCalculada(retiroISO));
}

function tarjetaColectaSiguiente(sola) {
    let v;
    try { v = colectaSiguienteVirtual(); } catch (e) { return ''; }
    if (!v) return '';
    const nf = n => Math.round(n).toLocaleString('es-AR');
    const f = d => fechaDeProyeccion(d, v.hoy);
    const nom = v.primero.it.title || v.primero.it.sku;
    const filas = v.filas.map(x => `<tr><td>${nombreItemPanel(x.it)}</td>${celdaUnidadesBorrador('siguiente', x)}<td>${x.agregado ? 'Agregado a mano.' : ''}${x.agregado || x.quiebre === null ? '' : (x.quiebre < v.entra ? 'Se queda sin stock el ' + escapeHtml(f(x.quiebre)) + ', antes de que entre esta colecta (' + escapeHtml(f(v.entra)) + '). ' : 'Si no se manda, se queda sin stock el ' + escapeHtml(f(x.quiebre)) + '. ')}${x.agregado ? '' : 'Cubre ' + escapeHtml(x.it.target_stock_days) + ' días de objetivo'}</td></tr>`).join('');
    const aviso = v.movida
        ? `<div class="pc-banner-sub pc-cmp-aviso">Movida a mano: la fecha recomendada era el ${escapeHtml(f(v.recomendado))}. ${v.quebran.length ? escapeHtml(pluralizar(v.quebran.length, 'producto se queda', 'productos se quedan')) + ' sin stock antes de que entre: ' + escapeHtml(v.quebran.slice(0, 5).map(c => c.it.title).join(', ')) + (v.quebran.length > 5 ? ' y ' + (v.quebran.length - 5) + ' más' : '') + '.' : 'Con esa fecha ningún producto se queda sin stock.'} <button type="button" class="btn btn-secondary btn-sm" onclick="restablecerRetiroAutomatica()">Volver a la fecha recomendada</button></div>`
        : '';
    const tarde = v.tarde > 0 ? ` Ojo: ${nom} igual queda ${v.tarde} ${v.tarde === 1 ? 'día' : 'días'} sin stock antes de que entre.` : '';
    const ayuda = 'Retiro recomendado: ' + f(v.retiro) + '. Entra a Full el ' + f(v.ingreso) + ' y queda en venta el ' + f(v.entra) + ' (' + demoraAcreditacionDias() + ' ' + (demoraAcreditacionDias() === 1 ? 'día' : 'días') + ' de acreditación: es un supuesto de la app, no un dato de Mercado Libre). La fecha la manda ' + nom + ', el primero que se queda sin stock (' + f(v.primero.quiebre) + ').' + tarde +
        '\n\nCon esta colecta todos los productos llegan hasta la que sigue, que apuntaría a los ' + v.objetivo + ' días: alrededor del ' + f(v.retiro + v.objetivo) + '. Cálculo de cada producto: stock de hoy, menos lo que vende hasta que entra (sin bajar de cero), más lo que traen las colectas ya cargadas' + (sola ? '' : ' y la de hoy') + '; se pide lo que falta para llegar a sus días de objetivo. Si algo cambia (otras unidades, otra fecha) se actualiza solo.';
    return tarjetaResumenColecta({
        id: sola ? 'colectaAutomaticaTarjeta' : 'colectaSiguienteTarjeta', seccion: 'Productos de la colecta siguiente', filas: filas, ayuda: ayuda, aviso: aviso,
        titulo: (sola ? 'Colecta automática' : 'Colecta siguiente') + ' (borrador)',
        retiro: f(v.retiro), retiroHtml: campoRetiro('siguiente', v.retiroISO, v.minimoISO, f(v.retiro)), productos: String(v.productos), unidades: nf(v.unidades),
        pie: filaAgregarArticulo('siguiente', v.filas),
        botones: `<button type="button" class="btn btn-secondary btn-sm" onclick="planillaDeTarjeta('siguiente')" title="Baja el Excel para cuando armes esta colecta; no guarda nada">Descargar planilla Excel</button>`
    });
}

function tarjetaColectaAutomatica() {
    const hoy = tarjetaColectaHoy();
    return hoy + tarjetaColectaSiguiente(!hoy);
}

// ── Días de stock de equilibrio ─────────────────────────────────────────────────────────────
// Los días objetivo son la cobertura que queda al ENTRAR una colecta. Para no quebrar entre una colecta y la siguiente esa cobertura tiene que
// durar hasta que llegue la otra: objetivo >= cada cuántos días entra una colecta. Con colectas semanales (DIAS_ENTRE_COLECTAS) el equilibrio es
// 7 días; con un objetivo menor el producto se queda sin stock (cadencia - objetivo) días de cada ciclo, aunque se arme todo a tiempo.
// La app no corrige el número del usuario (las decisiones son suyas): lo avisa. El margen por variación de ventas ya va en el ritmo protegido.
function equilibrioDeStock(it) {
    const objetivo = Number(it && it.target_stock_days) || 0;
    const eq = DIAS_ENTRE_COLECTAS;
    const corto = objetivo > 0 && objetivo < eq;
    return { objetivo: objetivo, equilibrio: eq, corto: corto, diasSinStock: corto ? eq - objetivo : 0, pct: corto ? Math.round((eq - objetivo) / eq * 100) : 0,
             plazo: primerDiaPosibleDeIngreso(it, new Date(), demoraAcreditacionDias(), null) };
}

function resumenEquilibrio(items) {
    const vivos = (items || []).filter(it => !it.pausado && Number(it.vpd) > 0);
    const eqs = vivos.map(it => ({ it: it, e: equilibrioDeStock(it) }));
    const objs = eqs.map(x => x.e.objetivo).filter(n => n > 0);
    const plazos = eqs.map(x => x.e.plazo).sort((a, b) => a - b);
    return { n: vivos.length, equilibrio: DIAS_ENTRE_COLECTAS,
             bajos: eqs.filter(x => x.e.corto).map(x => Object.assign({ it: x.it }, x.e)).sort((a, b) => a.objetivo - b.objetivo),
             minObjetivo: objs.length ? Math.min.apply(null, objs) : 0, maxObjetivo: objs.length ? Math.max.apply(null, objs) : 0,
             plazo: plazos.length ? plazos[Math.floor(plazos.length / 2)] : 0 };
}

// Lo que se le dice al usuario cuando un objetivo no alcanza (al cambiarlo y en los avisos).
function textoObjetivoCorto(b) {
    return 'Con ' + b.objetivo + (b.objetivo === 1 ? ' día' : ' días') + ' de objetivo no da: una colecta tarda unos ' + b.plazo + ' días en llegar desde que la armás y entran cada ' + b.equilibrio +
        ' días, así que te quedás sin stock unos ' + b.diasSinStock + ' de cada ' + b.equilibrio + ' días (' + b.pct + ' % de las ventas). Para no quebrar necesitás ' + b.equilibrio + ' días o más.';
}

// Solo aparece si hay productos que no dan; si todo está en equilibrio no ocupa lugar.
function tarjetaEquilibrio() {
    let r;
    try { r = resumenEquilibrio(itemsData); } catch (e) { return ''; }
    if (!r.n || !r.bajos.length) return '';
    const filas = r.bajos.map(b => `<tr><td>${nombreItemPanel(b.it)}</td><td class="pc-num">${escapeHtml(b.objetivo)} d</td><td>Sin stock unos ${escapeHtml(b.diasSinStock)} de cada ${b.equilibrio} días (${escapeHtml(b.pct)} % de las ventas)</td></tr>`).join('');
    return `<div class="pc-banner pc-banner-aviso" id="equilibrioTarjeta">
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">${pluralizar(r.bajos.length, 'producto tiene', 'productos tienen')} un objetivo que no da (equilibrio: ${r.equilibrio} días)</div>
            <div class="pc-banner-sub">Una colecta tarda unos ${escapeHtml(r.plazo)} días en llegar y entran cada ${r.equilibrio}: con menos de ${r.equilibrio} días de objetivo van a quebrar aunque armes todo a tiempo. Subí el objetivo a ${r.equilibrio} días o más.</div>
        </div>
        <table class="pc-table"><thead><tr><th>Producto</th><th class="pc-num">Objetivo</th><th>Qué pasa</th></tr></thead><tbody>${filas}</tbody></table>
    </div>`;
}

// Avisos que se calculan con lo que se ve en pantalla. Cada uno tiene un id que cambia si cambia la situación.
function avisosDelPanel() {
    const lista = [];
    if (!itemsData || !itemsData.length) return lista;
    itemsData.forEach(it => {
        const e = it.exceso_colecta;
        if (!e || it.pausado) return;
        const editable = !!colectaConItem(it);
        lista.push({
            id: 'exceso:' + it.id + ':' + e.en_colecta + ':' + e.recomendado, tipo: 'exceso', itemId: it.id,
            titulo: 'Colecta con exceso: ' + (it.title || it.sku),
            detalle: 'Mandás ' + e.en_colecta + ' u. y a este ritmo cubren ' + Math.round(e.cobertura_dias) + ' días; tu objetivo es ' + e.objetivo + '. Con ' + e.recomendado + ' u. alcanza: sacá ' + e.sacar + '.' +
                (editable ? '' : ' Esa colecta ya no se puede cambiar desde acá.'),
            accion: editable ? 'Sacar ' + e.sacar + ' u.' : null
        });
    });
    try {
        const q = resumenEquilibrio(itemsData);
        if (q.bajos.length) {
            lista.push({
                id: 'equilibrio:' + q.bajos.map(b => b.it.id + '-' + b.objetivo).join(','), tipo: 'equilibrio',
                titulo: 'Objetivo de stock por debajo del equilibrio (' + q.equilibrio + ' días)',
                detalle: (q.bajos.length > 1 ? pluralizar(q.bajos.length, 'producto tiene', 'productos tienen') + ' un objetivo que no da. Por ejemplo ' + (q.bajos[0].it.title || q.bajos[0].it.sku) + ': ' : (q.bajos[0].it.title || q.bajos[0].it.sku) + ': ') + textoObjetivoCorto(q.bajos[0]),
                accion: null
            });
        }
    } catch (e) { /* sin datos todavía */ }
    // El aviso "Colecta automática para crear" se sacó a pedido de Guillermo (2026-11-23): no se usa. La colecta automática sigue en el Resumen.
    return lista;
}

function avisosEmergentesVistos() {
    try { return JSON.parse(localStorage.getItem('envioBotFullAvisosVistos') || '[]') || []; } catch (e) { return []; }
}
function marcarAvisosEmergentesVistos(ids) {
    try {
        const todos = avisosEmergentesVistos().concat(ids);
        localStorage.setItem('envioBotFullAvisosVistos', JSON.stringify(todos.slice(-200)));
    } catch (e) { /* sin almacenamiento: puede volver a aparecer */ }
}

function cerrarAvisosEmergentes() {
    const cont = document.getElementById('avisosEmergentes');
    if (cont) cont.innerHTML = '';
}

function cerrarAvisoEmergente(boton) {
    const tarjeta = boton && boton.closest('.aviso-emergente');
    if (tarjeta) tarjeta.remove();
}

// Muestra una vez cada aviso nuevo (en el lugar que ocupaba el cartel de eventos) y lo da por leído; sigue visible en la
// ventana de Avisos mientras no se corrija. Como mucho 3 a la vez; el resto se avisa con una línea.
function mostrarAvisosEmergentes() {
    const cont = document.getElementById('avisosEmergentes');
    if (!cont) return;
    const vistos = avisosEmergentesVistos();
    const nuevos = avisosDelPanel().filter(a => vistos.indexOf(a.id) === -1);
    if (!nuevos.length) return;
    const tarjetas = nuevos.slice(0, 3).map(a => {
        const boton = a.accion
            ? `<button type="button" class="btn btn-sm${a.tipo === 'exceso' ? ' btn-sacar' : ''}" onclick="${a.tipo === 'exceso' ? 'sacarDeColecta(' + Number(a.itemId) + ')' : 'cerrarAvisosEmergentes(); abrirModalColecta()'}">${escapeHtml(a.accion)}</button>`
            : '';
        return `<div class="aviso-emergente ae-${a.tipo}" role="alert">
            <div class="ae-texto"><div class="ae-titulo">${escapeHtml(a.titulo)}</div><div class="ae-detalle">${escapeHtml(a.detalle)}</div></div>
            <div class="ae-acciones">${boton}<button type="button" class="btn btn-secondary btn-sm" onclick="cerrarAvisoEmergente(this)">Entendido</button></div>
        </div>`;
    });
    if (nuevos.length > 3) {
        tarjetas.push(`<div class="aviso-emergente"><div class="ae-texto"><div class="ae-detalle">Y ${nuevos.length - 3} avisos más en la ventana de Avisos.</div></div>
            <div class="ae-acciones"><button type="button" class="btn btn-secondary btn-sm" onclick="cerrarAvisoEmergente(this); abrirAvisos()">Ver avisos</button></div></div>`);
    }
    cont.innerHTML += tarjetas.join('');
    marcarAvisosEmergentesVistos(nuevos.map(a => a.id));
}

// Envíos "En tránsito" que ya deberían haber llegado: casi seguro quedaron mal marcados. El servidor ya no los cuenta como "en camino"
// pasados DIAS_GRACIA_TRANSITO días de su fecha de ingreso (proyeccion.transito_vencido, mismo número); acá se avisa para que se cierren.
const DIAS_GRACIA_TRANSITO = 3;
function enviosEnTransitoVencidos() {
    const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
    return (colectasData || []).filter(c => c && c.estado === 'in_transit' && c.etapa !== 'recibida' && c.fecha_ingreso &&
        diasEntreFechas(parsearFechaLocal(c.fecha_ingreso), hoy0) > DIAS_GRACIA_TRANSITO);
}

function htmlAvisoEnviosVencidos() {
    const lista = enviosEnTransitoVencidos();
    if (!lista.length) return '';
    const nombres = lista.map(c => `<b>${escapeHtml(numeroCorto(c.codigo))}</b> (ingreso estimado ${escapeHtml(formatearFechaCorta(c.fecha_ingreso))})`).join(', ');
    return `<div class="pc-banner pc-banner-aviso" id="enviosVencidosAviso">
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">${lista.length === 1 ? 'Un envío sigue' : lista.length + ' envíos siguen'} "En tránsito" pero ya ${lista.length === 1 ? 'debería haber llegado' : 'deberían haber llegado'}</div>
            <div class="pc-banner-sub">${nombres}. Si ya llegó a Full, marcalo como "Ingresado en Full" en el historial de envíos; mientras tanto el cálculo no lo cuenta como mercadería en camino.</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="abrirHistorialColectas()">Ir al historial</button>
    </div>`;
}

// ── Reloj de la facturación perdida por quiebres (últimos 30 días) ───────────────────────────────────
// Por cada producto: días sin stock en los últimos 30 (lo que la app anotó cada día) x lo que vendía por día cuando tenía stock x precio de venta.
// Es una estimación de ventas que no se hicieron, no plata que se haya gastado (facturación, no ganancia). Sin el precio (se trae de Mercado Libre) se muestran los días y las unidades.
function fechaLargaISO(iso) { return String(iso || '').split('-').reverse().join('/'); }

// "03/11 al 08/11 (6 días)", "10/11 (1 día)"; si todavía sigue sin stock lo dice.
function textoPeriodo(t, conAnio) {
    const f = conAnio ? fechaLargaISO : formatearFechaCorta;
    const rango = t.desde === t.hasta ? f(t.desde) : f(t.desde) + ' al ' + f(t.hasta);
    return rango + ' (' + t.dias + (t.dias === 1 ? ' día' : ' días') + ')' + (t.enCurso ? ', sigue sin stock' : '');
}

// Período del reloj (pedido de Guillermo, 2026-11-30): últimos 30 días, mes anterior o mes en curso. Vale mientras la página siga abierta.
let relojRango = '30d';
const MESES_RELOJ = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function rangoReloj(clave) {
    clave = clave || relojRango;
    const hoy = new Date();
    const h0 = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    let desde, hasta, titulo, texto;
    if (clave === 'mesAnt') {
        desde = new Date(h0.getFullYear(), h0.getMonth() - 1, 1);
        hasta = new Date(h0.getFullYear(), h0.getMonth(), 0);
        titulo = MESES_RELOJ[desde.getMonth()] + ' ' + desde.getFullYear();
        texto = 'el mes anterior (' + titulo + ')';
    } else if (clave === 'mesAct') {
        desde = new Date(h0.getFullYear(), h0.getMonth(), 1);
        hasta = h0;
        titulo = MESES_RELOJ[desde.getMonth()] + ' ' + desde.getFullYear() + ' hasta hoy';
        texto = 'el mes en curso (' + MESES_RELOJ[desde.getMonth()] + ')';
    } else {
        clave = '30d';
        desde = new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() - 29);
        hasta = h0;
        titulo = 'últimos 30 días';
        texto = 'los últimos 30 días';
    }
    return { clave: clave, desde: desde, hasta: hasta, desdeISO: claveDiaLocal(desde), hastaISO: claveDiaLocal(hasta), dias: diasEntreFechas(desde, hasta) + 1, titulo: titulo, texto: texto };
}
function cambiarRangoReloj(clave) {
    relojRango = clave;
    const el = document.getElementById('relojPerdidas');
    if (el) el.outerHTML = tarjetaRelojPerdidas();
}
// Los períodos sin stock del producto (el servidor manda desde el 1° del mes anterior), recortados al rango elegido.
function periodosEnRango(it, r) {
    const fuente = Array.isArray(it.periodos_hist) ? it.periodos_hist : (it.periodos_sin_stock || []);
    const salida = [];
    fuente.forEach(t => {
        const desde = t.desde > r.desdeISO ? t.desde : r.desdeISO;
        const hasta = t.hasta < r.hastaISO ? t.hasta : r.hastaISO;
        if (desde > hasta) return;
        salida.push({ desde: desde, hasta: hasta, dias: diasEntreFechas(parsearFechaLocal(desde), parsearFechaLocal(hasta)) + 1, en_curso: !!t.en_curso && hasta === t.hasta });
    });
    return salida;
}

function perdidaPorQuiebres(rango) {
    const r0 = rango || rangoReloj();
    const filas = [];
    (itemsData || []).forEach(it => {
        const enRango = periodosEnRango(it, r0);
        let dias = enRango.reduce((a, t) => a + t.dias, 0);
        // Servidor viejo sin el detalle por día: queda el total de 30 días (solo sirve para ese rango).
        if (!enRango.length && !Array.isArray(it.periodos_hist) && r0.clave === '30d') dias = Math.min(30, Number(it.dias_sin_stock_30d) || 0);
        if (dias <= 0) return;
        const vpd = Number(it.vpd_base) > 0 ? Number(it.vpd_base) : (Number(it.vpd) || 0);
        const unidades = Math.round(dias * vpd);
        const precio = Number(it.precio) > 0 ? Number(it.precio) : null;
        const periodos = enRango.map(t => ({ desde: t.desde, hasta: t.hasta, dias: t.dias, enCurso: !!t.en_curso, unidades: Math.round(t.dias * vpd), plata: precio !== null ? Math.round(t.dias * vpd) * precio : null }));
        filas.push({ it: it, dias: dias, unidades: unidades, precio: precio, plata: precio !== null ? unidades * precio : null, periodos: periodos });
    });
    filas.sort((a, b) => ((b.plata || 0) - (a.plata || 0)) || (b.dias - a.dias));
    const plata = filas.reduce((a, f) => a + (f.plata || 0), 0);
    // Lo vendido en el rango: las ventas de 30 días llevadas a los días del rango (estimación).
    let vendido = 0;
    (itemsData || []).forEach(it => { if (Number(it.precio) > 0) vendido += (Number(it.ventas_30d) || 0) * Number(it.precio) * r0.dias / 30; });
    return { rango: r0, filas: filas, plata: plata, vendido: vendido, pct: plata + vendido > 0 ? plata / (plata + vendido) : 0,
             sinPrecio: filas.filter(f => f.plata === null).length, hayPrecios: (itemsData || []).some(it => Number(it.precio) > 0),
             dias: filas.reduce((a, f) => a + f.dias, 0), unidades: filas.reduce((a, f) => a + f.unidades, 0) };
}

// Baja un Excel con lo mismo que muestra la lista del reloj. El archivo lo arma el servidor (no guarda nada).
async function exportarPerdidasExcel() {
    let r;
    try { r = perdidaPorQuiebres(); } catch (e) { return; }
    if (!r.filas.length) { showToast('No hay quiebres para exportar.', 'info'); return; }
    const hoy = new Date();
    const rg = r.rango;
    const dd = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
    const n = r.filas.length;
    const promedio = (r.dias / n).toFixed(1).replace('.', ',');
    const registros = r.filas.map(f => f.it.stock_registrado_desde).filter(Boolean).sort();
    const notas = [
        'Cómo se calcula: días sin stock x lo que el producto vendía por día cuando tenía stock x precio de venta. Es una estimación de lo que se dejó de vender (facturación), no ganancia.',
        'Solo cuenta los días que EnvioBot Full registró' + (registros.length ? ' (hay registro desde el ' + fechaLargaISO(registros[0]) + ')' : '') + '. Un día cuenta como sin stock si en todo el día el stock en Full fue cero.'
    ];
    if (r.sinPrecio) notas.push('Hay ' + r.sinPrecio + (r.sinPrecio === 1 ? ' producto sin precio' : ' productos sin precio') + ': no suma a la facturación perdida.');
    const resumen = {
        nombre: 'Resumen', titulo: 'Facturación perdida por quiebres de stock',
        subtitulo: rg.titulo.charAt(0).toUpperCase() + rg.titulo.slice(1) + ' (del ' + dd(rg.desde) + ' al ' + dd(rg.hasta) + '). Generado el ' + dd(hoy) + '.',
        kpis: [{ rotulo: 'FACTURACIÓN PERDIDA', valor: r.hayPrecios ? Math.round(r.plata) : 'Sin precios', formato: r.hayPrecios ? 'pesos' : 'texto' },
               { rotulo: 'PRODUCTOS CON QUIEBRE', valor: n, formato: 'numero' },
               { rotulo: 'UNIDADES SIN VENDER', valor: r.unidades, formato: 'numero' },
               { rotulo: 'DÍAS SIN STOCK (PROMEDIO)', valor: promedio, formato: 'texto' },
               { rotulo: 'DE LO QUE SE PODÍA VENDER', valor: r.hayPrecios && r.vendido > 0 ? (r.pct * 100).toFixed(1).replace('.', ',') + ' %' : '-', formato: 'texto' }],
        columnas: ['Producto', 'SKU', 'Desde', 'Hasta', 'Días sin stock', 'Unidades sin vender', 'Precio de venta', 'Facturación perdida'],
        formatos: ['texto', 'texto', 'fecha', 'fecha', 'numero', 'numero', 'pesos', 'pesos'], anchos: [46, 14, 14, 22, 13, 16, 16, 20],
        filas: [],
        notas: notas
    };
    // Una fila por período (un producto con dos quiebres sale en dos filas, cada una con su Desde y su Hasta).
    r.filas.forEach(f => {
        if (!f.periodos.length) { resumen.filas.push([f.it.title || '', f.it.sku || '', 'sin detalle', '', f.dias, f.unidades, f.precio, f.plata]); return; }
        f.periodos.slice().sort((a, b) => String(a.desde).localeCompare(String(b.desde))).forEach(t =>
            resumen.filas.push([f.it.title || '', f.it.sku || '', fechaLargaISO(t.desde), fechaLargaISO(t.hasta) + (t.enCurso ? ' (sigue)' : ''), t.dias, t.unidades, f.precio, t.plata]));
    });
    resumen.filas.push(['Total', '', '', '', resumen.filas.reduce((a, x) => a + (x[4] || 0), 0), r.unidades, null, r.hayPrecios ? Math.round(r.plata) : null]);
    const hojaDetalle = {
        nombre: 'Por producto', titulo: 'Total por producto',
        subtitulo: 'Lo mismo, sumado por producto: cuántos períodos sin stock tuvo y cuántos días en total (' + rg.titulo + ').',
        columnas: ['Producto', 'SKU', 'Períodos sin stock', 'Días sin stock', 'Unidades sin vender', 'Precio de venta', 'Facturación perdida'],
        formatos: ['texto', 'texto', 'numero', 'numero', 'numero', 'pesos', 'pesos'], anchos: [46, 14, 16, 14, 16, 16, 20],
        filas: r.filas.map(f => [f.it.title || '', f.it.sku || '', f.periodos.length, f.dias, f.unidades, f.precio, f.plata])
    };
    hojaDetalle.filas.push(['Total', '', hojaDetalle.filas.reduce((a, x) => a + x[2], 0), r.dias, r.unidades, null, r.hayPrecios ? Math.round(r.plata) : null]);
    const ev = serieQuiebresDiarios(rg);
    const hojaDias = {
        nombre: 'Día por día', titulo: 'Evolución día por día (' + rg.titulo + ')',
        subtitulo: 'Cuántos productos estuvieron sin stock cada día y cuánta facturación se dejó de vender. Tendencia: ' +
            ({ mejora: 'mejorando', empeora: 'empeorando', estable: 'estable', sin: 'sin quiebres', poco: 'todavía hay pocos días registrados para comparar', corto: 'el período tiene menos de 14 días para comparar' })[ev.tendencia] + '.',
        columnas: ['Fecha', 'Productos sin stock', 'Unidades sin vender', 'Facturación perdida'],
        formatos: ['fecha', 'numero', 'numero', 'pesos'], anchos: [16, 20, 20, 22],
        filas: ev.dias.map(d => [fechaLargaISO(d.iso), d.productos, Math.round(d.unidades), ev.hayPrecios ? Math.round(d.plata) : null]),
        notas: ['Se calcula con los períodos sin stock que anotó la app y con lo que vende hoy cada producto (es una estimación).']
    };
    hojaDias.filas.push(['Total', ev.dias.reduce((a, d) => a + d.productos, 0), Math.round(ev.dias.reduce((a, d) => a + d.unidades, 0)), ev.hayPrecios ? Math.round(ev.dias.reduce((a, d) => a + d.plata, 0)) : null]);
    const hoyISO = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + String(hoy.getDate()).padStart(2, '0');
    try {
        const resp = await fetch(`${API_BASE}/full/exportar/tabla-xlsx`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ hojas: [resumen, hojaDetalle, hojaDias], nombre: 'Facturacion-perdida-por-quiebres-' + rg.desdeISO + '-al-' + rg.hastaISO })
        });
        if (!resp.ok) { showToast('No se pudo armar el Excel.', 'error'); return; }
        const url = URL.createObjectURL(await resp.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Facturacion-perdida-por-quiebres-' + rg.desdeISO + '-al-' + rg.hastaISO + '.xlsx';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        showToast('Se bajó ' + link.download, 'success', 5000);
    } catch (e) {
        showToast('Error de conexión. Probá de nuevo.', 'error');
    }
}

// ¿Mejoramos o empeoramos? Día por día de los últimos 30: cuántos productos estuvieron sin stock y cuánta facturación se dejó de vender.
// Se arma con los períodos sin stock que anotó la app (un producto cuenta en cada día que estuvo en cero) y con lo que vende hoy cada producto.
// La tendencia compara los últimos 7 días con los 7 anteriores (más de 15 % de diferencia; menos que eso es "estable").
function serieQuiebresDiarios(rango) {
    const r0 = rango || rangoReloj();
    const dias = [], idx = {};
    for (let d = r0.desde; d <= r0.hasta; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
        const iso = claveDiaLocal(d);
        idx[iso] = dias.length;
        dias.push({ iso: iso, productos: 0, unidades: 0, plata: 0, items: [] });
    }
    (itemsData || []).forEach(it => {
        const vpd = Number(it.vpd_base) > 0 ? Number(it.vpd_base) : (Number(it.vpd) || 0);
        const precio = Number(it.precio) > 0 ? Number(it.precio) : 0;
        periodosEnRango(it, r0).forEach(t => {
            const fin = parsearFechaLocal(t.hasta);
            for (let d = parsearFechaLocal(t.desde); d <= fin; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
                const i = idx[claveDiaLocal(d)];
                if (i === undefined) continue;
                dias[i].productos += 1;
                dias[i].unidades += vpd;
                dias[i].plata += vpd * precio;
                dias[i].items.push({ it: it, unidades: vpd, plata: precio ? vpd * precio : null });
            }
        });
    });
    const hayPrecios = (itemsData || []).some(it => Number(it.precio) > 0);
    const campo = hayPrecios ? 'plata' : 'productos';
    const suma = (a, b) => dias.slice(a, b).reduce((acc, d) => acc + d[campo], 0);
    const L = dias.length;
    const ult = suma(Math.max(0, L - 7), L), ant = suma(Math.max(0, L - 14), Math.max(0, L - 7));
    const registros = (itemsData || []).map(it => it.stock_registrado_desde).filter(Boolean).sort();
    const diasRegistrados = registros.length ? Math.max(0, Math.min(L, diasEntreFechas(parsearFechaLocal(registros[0]), r0.hasta) + 1)) : 0;
    let tendencia, cambio = null;
    if (L < 14) tendencia = 'corto';
    else if (diasRegistrados < 14) tendencia = 'poco';
    else if (ult === 0 && ant === 0) tendencia = 'sin';
    else {
        cambio = ant > 0 ? (ult - ant) / ant : 1;
        tendencia = cambio <= -0.15 ? 'mejora' : (cambio >= 0.15 ? 'empeora' : 'estable');
    }
    return { rango: r0, dias: dias, hayPrecios: hayPrecios, ult: ult, ant: ant, cambio: cambio, tendencia: tendencia, diasRegistrados: diasRegistrados, max: Math.max.apply(null, dias.map(d => d[campo]).concat([0])) };
}

// Gráfico de barras, una por día con su fecha. Clic derecho sobre un día: ventanita con los productos sin stock y lo que no se facturó.
let ultimaSerieQuiebres = null;
let relojDetalleAbierto = false;
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function pesosCortos(n) {
    n = Math.round(n || 0);
    if (n >= 1000000) return '$ ' + (n / 1000000).toFixed(1).replace('.', ',').replace(',0', '') + ' M';
    if (n >= 1000) return '$ ' + Math.round(n / 1000).toLocaleString('es-AR') + ' mil';
    return '$ ' + n.toLocaleString('es-AR');
}

function htmlEvolucionQuiebres(rango) {
    let e;
    try { e = serieQuiebresDiarios(rango); } catch (err) { return ''; }
    ultimaSerieQuiebres = e;
    const peso = n => '$ ' + Math.round(n).toLocaleString('es-AR');
    const campo = e.hayPrecios ? 'plata' : 'productos';
    const hoyISO = claveDiaLocal(new Date());
    const L = e.dias.length;
    const cols = e.dias.map((d, i) => {
        const v = d[campo];
        const alto = e.max > 0 && v > 0 ? Math.max(4, Math.round(v / e.max * 100)) : 0;
        const [a, m, dd] = d.iso.split('-').map(Number);
        const dow = new Date(a, m - 1, dd).getDay();
        const cambioMes = i > 0 && dd === 1;
        const clases = ['pc-evol-col', i >= L - 7 ? 'pc-evol-ultima' : '', d.iso === hoyISO ? 'pc-evol-hoy' : '', (dow === 0 || dow === 6) ? 'pc-evol-finde' : '', v > 0 ? '' : 'pc-evol-cero', cambioMes ? 'pc-evol-mes' : ''].filter(Boolean).join(' ');
        const intensidad = e.max > 0 ? (0.25 + 0.75 * v / e.max).toFixed(2) : '0';
        const tip = nombreDiaColecta(d.iso) + ': ' + (d.productos ? pluralizar(d.productos, 'producto sin stock', 'productos sin stock') + (e.hayPrecios ? ', ' + peso(d.plata) + ' sin facturar' : '') + '. Clic derecho para ver el detalle.' : 'ningún producto sin stock.');
        const valor = v > 0 ? `<span class="pc-evol-valor">${escapeHtml(e.hayPrecios ? (v >= 1000000 ? (v / 1000000).toFixed(1).replace('.', ',') + 'M' : Math.round(v / 1000) + 'k') : String(v))}</span>` : '';
        return `<div class="${clases}"${cambioMes ? ` data-mes="${MESES_CORTOS[m - 1]}"` : ''} title="${escapeHtml(tip)}" oncontextmenu="return abrirDiaQuiebres(event, ${i})">
            <div class="pc-evol-area">${valor}<div class="pc-evol-barra" style="height:${alto}%;--n:${intensidad}"></div></div>
            <div class="pc-evol-fecha"><b>${dd}</b><span>${MESES_CORTOS[m - 1]}</span></div></div>`;
    }).join('');
    const fmt = n => e.hayPrecios ? peso(n) : n + (n === 1 ? ' producto-día' : ' productos-día');
    const pct = e.cambio === null ? '' : ' (' + (e.cambio > 0 ? '+' : '') + Math.round(e.cambio * 100) + ' %)';
    const ultimos = e.rango.clave === 'mesAnt' ? 'Últimos 7 días del mes: ' : 'Últimos 7 días: ';
    const comp = ultimos + fmt(e.ult) + '. Los 7 anteriores: ' + fmt(e.ant) + pct + '.';
    const veredictos = {
        mejora: ['pc-evol-mejora', 'Mejorando', comp],
        empeora: ['pc-evol-empeora', 'Empeorando', comp],
        estable: ['pc-evol-estable', 'Estable', comp],
        sin: ['pc-evol-mejora', 'Sin quiebres', 'No hubo productos sin stock en las últimas dos semanas' + (e.rango.clave === 'mesAnt' ? ' de ese mes.' : '.')],
        corto: ['pc-evol-estable', 'Mes recién empezado', 'Van ' + L + (L === 1 ? ' día' : ' días') + ' del mes: hacen falta al menos 14 para comparar semanas.'],
        poco: ['pc-evol-estable', 'Pocos días registrados', 'La app registra el stock desde hace ' + e.diasRegistrados + (e.diasRegistrados === 1 ? ' día' : ' días') + ': hacen falta al menos 14 para comparar semanas.']
    };
    const v = veredictos[e.tendencia];
    return `<div class="pc-reloj-evol">
        <div class="pc-evol-cab"><span class="pc-evol-tit">${e.hayPrecios ? 'Facturación perdida por día' : 'Productos sin stock por día'}</span><span class="pc-evol-chip ${v[0]}">${escapeHtml(v[1])}</span><span class="pc-evol-texto">${escapeHtml(v[2])}</span></div>
        <div class="pc-evol-graf"><div class="pc-evol-escala"><span>${escapeHtml(e.max > 0 ? (e.hayPrecios ? pesosCortos(e.max) : String(e.max)) : '')}</span><span>0</span></div>
            <div class="pc-evol-scroll"><div class="pc-evol-cols">${cols}</div></div></div>
        <div class="pc-evol-pie">Cuanto más intensa la barra, más facturación se perdió ese día. Los últimos 7 días van resaltados, los fines de semana sombreados y la línea punteada marca el cambio de mes. Clic derecho sobre un día para ver qué productos estaban sin stock.</div>
    </div>`;
}

// Ventanita con el detalle de un día (clic derecho sobre la barra). Se cierra con un clic afuera o con Escape.
function abrirDiaQuiebres(ev, i) {
    ev.preventDefault();
    const e = ultimaSerieQuiebres;
    const d = e && e.dias[i];
    if (!d) return false;
    document.querySelectorAll('.pc-evol-popup').forEach(x => x.remove());
    const peso = n => '$ ' + Math.round(n).toLocaleString('es-AR');
    const filas = d.items.slice().sort((a, b) => (b.plata || 0) - (a.plata || 0)).map(x =>
        `<tr><td>${escapeHtml(x.it.title || x.it.sku || '')}<span class="pc-sku">${escapeHtml(x.it.sku || '')}</span></td><td class="pc-num">${escapeHtml(String(Math.round(x.unidades * 10) / 10).replace('.', ','))} u.</td><td class="pc-num"><b>${x.plata === null ? 'sin precio' : escapeHtml(peso(x.plata))}</b></td></tr>`).join('');
    const caja = document.createElement('div');
    caja.className = 'pc-evol-popup';
    caja.setAttribute('role', 'dialog');
    caja.innerHTML = `<div class="pc-evol-popup-cab"><b>${escapeHtml(nombreDiaColecta(d.iso))}</b><button type="button" class="pc-evol-popup-x" aria-label="Cerrar">&times;</button></div>` +
        (d.items.length
            ? `<table class="pc-table"><thead><tr><th>Producto sin stock</th><th class="pc-num">Sin vender</th><th class="pc-num">Sin facturar</th></tr></thead><tbody>${filas}</tbody></table>
               <div class="pc-evol-popup-total">${escapeHtml(pluralizar(d.items.length, 'producto', 'productos'))}${e.hayPrecios ? ' · no se facturaron <b>' + escapeHtml(peso(d.plata)) + '</b>' : ''}</div>`
            : '<div class="pc-vacio">Ese día no hubo productos sin stock.</div>') +
        '<div class="pc-evol-popup-nota">Estimación con lo que vende hoy cada producto por día.</div>';
    document.body.appendChild(caja);
    const ancho = caja.offsetWidth, alto = caja.offsetHeight;
    caja.style.left = Math.max(8, Math.min(ev.clientX + 8, window.innerWidth - ancho - 8)) + 'px';
    caja.style.top = Math.max(8, Math.min(ev.clientY + 8, window.innerHeight - alto - 8)) + 'px';
    const cerrar = () => { caja.remove(); document.removeEventListener('mousedown', fuera, true); document.removeEventListener('keydown', tecla, true); };
    const fuera = x => { if (!caja.contains(x.target)) cerrar(); };
    const tecla = x => { if (x.key === 'Escape') cerrar(); };
    caja.querySelector('.pc-evol-popup-x').onclick = cerrar;
    setTimeout(() => { document.addEventListener('mousedown', fuera, true); document.addEventListener('keydown', tecla, true); }, 0);
    return false;
}

// El detalle de productos del reloj se abre con su botón (no al pasar el mouse) y queda así mientras la página siga abierta.
function alternarDetalleReloj(boton) {
    relojDetalleAbierto = !relojDetalleAbierto;
    const tarjeta = document.getElementById('relojPerdidas');
    if (tarjeta) tarjeta.classList.toggle('detalle-abierto', relojDetalleAbierto);
    if (boton) boton.textContent = relojDetalleAbierto ? 'Ocultar el detalle' : 'Ver el detalle';
}

// Mes anterior y este mes, en la misma tarjeta (pedido de Guillermo, 2026-12-01). Para comparar meses de distinto largo se muestra también
// lo perdido por día.
function htmlMesesReloj() {
    let ant, act;
    try { ant = perdidaPorQuiebres(rangoReloj('mesAnt')); act = perdidaPorQuiebres(rangoReloj('mesAct')); } catch (e) { return ''; }
    const peso = n => '$ ' + Math.round(n).toLocaleString('es-AR');
    const conPlata = ant.hayPrecios;
    const total = x => conPlata ? x.plata : x.unidades;
    const fmt = x => conPlata ? peso(x) : Math.round(x).toLocaleString('es-AR') + ' u.';
    const porDia = x => total(x) / Math.max(1, x.rango.dias);
    const caja = (x, rotulo, extra) => `<div class="pc-reloj-mes">
        <div class="pc-reloj-mes-rot">${escapeHtml(rotulo)}</div>
        <div class="pc-reloj-mes-monto">${escapeHtml(x.filas.length ? fmt(total(x)) : 'Sin quiebres')}</div>
        <div class="pc-reloj-mes-sub">${escapeHtml(pluralizar(x.filas.length, 'producto', 'productos'))} · ${escapeHtml(fmt(porDia(x)))} por día</div>${extra || ''}</div>`;
    let cmp = '';
    if (porDia(ant) > 0 || porDia(act) > 0) {
        const cambio = porDia(ant) > 0 ? (porDia(act) - porDia(ant)) / porDia(ant) : null;
        cmp = cambio === null ? '<div class="pc-reloj-mes-cmp pc-evol-empeora">El mes anterior no tuvo quiebres registrados.</div>'
            : `<div class="pc-reloj-mes-cmp ${cambio > 0.15 ? 'pc-evol-empeora' : (cambio < -0.15 ? 'pc-evol-mejora' : 'pc-evol-estable')}">${cambio > 0 ? '+' : ''}${Math.round(cambio * 100)} % por día contra el mes anterior</div>`;
    }
    const mAnt = MESES_RELOJ[ant.rango.desde.getMonth()], mAct = MESES_RELOJ[act.rango.desde.getMonth()];
    return `<div class="pc-reloj-meses">${caja(ant, 'Mes anterior · ' + mAnt)}${caja(act, 'Este mes · ' + mAct + ' hasta hoy', cmp)}</div>`;
}

function tarjetaRelojPerdidas() {
    let r;
    try { r = perdidaPorQuiebres(); } catch (e) { return ''; }
    const peso = n => '$ ' + Math.round(n).toLocaleString('es-AR');
    const nf = n => Math.round(n).toLocaleString('es-AR');
    const n = r.filas.length;
    // Esfera: 12 marcas de reloj y un arco que muestra qué parte de las ventas posibles se perdió (perdido / (vendido + perdido)).
    const C = 2 * Math.PI * 46;
    const arco = r.hayPrecios ? Math.min(1, r.pct) * C : 0;
    let marcas = '';
    for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        marcas += `<line x1="${(60 + 54 * Math.sin(a)).toFixed(1)}" y1="${(60 - 54 * Math.cos(a)).toFixed(1)}" x2="${(60 + 58 * Math.sin(a)).toFixed(1)}" y2="${(60 - 58 * Math.cos(a)).toFixed(1)}" class="pc-reloj-marca"/>`;
    }
    const esfera = `<svg class="pc-reloj-esfera" width="128" height="128" viewBox="0 0 120 120" role="img" aria-label="${escapeHtml(r.hayPrecios ? 'Se perdió el ' + (r.pct * 100).toFixed(1).replace('.', ',') + ' % de las ventas posibles' : 'Sin precios todavía')}">${marcas}
        <circle cx="60" cy="60" r="46" class="pc-reloj-pista"/>
        <circle cx="60" cy="60" r="46" class="pc-reloj-arco" stroke-dasharray="${arco.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/>
        <text x="60" y="58" text-anchor="middle" class="pc-dona-num">${n}</text><text x="60" y="76" text-anchor="middle" class="pc-dona-txt">${n === 1 ? 'producto' : 'productos'}</text></svg>`;
    let monto, sub;
    if (!n) {
        monto = 'Sin quiebres';
        sub = 'Ningún producto se quedó sin stock en los días que la app registró en ' + r.rango.texto + '.';
    } else if (!r.hayPrecios) {
        monto = nf(r.unidades) + ' u. sin vender';
        sub = 'Todavía no tengo los precios de tus publicaciones: se traen de Mercado Libre en una de las próximas sincronizaciones y acá aparece la facturación.';
    } else {
        monto = peso(r.plata);
        sub = `${pluralizar(n, 'producto se quedó', 'productos se quedaron')} sin stock (${n === 1 ? '' : 'cada uno estuvo sin stock ' + (r.dias / n).toFixed(1).replace('.', ',') + ' días en promedio, hasta ' + Math.max.apply(null, r.filas.map(f => f.dias)) + ' el que más; '}unas ${nf(r.unidades)} u. sin vender)` +
            (r.vendido > 0 ? `: el ${(r.pct * 100).toFixed(1).replace('.', ',')} % de lo que se podía vender.` : '.') +
            (r.sinPrecio ? ` Sin precio: ${r.sinPrecio}.` : '');
    }
    const filas = r.filas.map(f => `<tr><td>${nombreItemPanel(f.it)}</td><td class="pc-reloj-cuando">${f.periodos.length ? f.periodos.map(t => escapeHtml(textoPeriodo(t, false))).join('<br>') : '<span class="pc-reloj-sd">sin detalle</span>'}</td><td class="pc-num">${nf(f.dias)} ${f.dias === 1 ? 'día' : 'días'}</td><td class="pc-num">${nf(f.unidades)} u.</td><td class="pc-num"><b>${f.plata !== null ? peso(f.plata) : 'sin precio'}</b></td></tr>`).join('');
    const lista = n ? `<div class="pc-reloj-lista"><div class="pc-reloj-lista-tit">Productos que se quedaron sin stock (de más a menos plata)</div>
        <table class="pc-table"><thead><tr><th>Producto</th><th>Cuándo se quedó sin stock</th><th class="pc-num">Total sin stock</th><th class="pc-num">Sin vender</th><th class="pc-num">Perdido</th></tr></thead><tbody>${filas}</tbody></table>
        <div class="pc-reloj-lista-pie">Estimación: días sin stock x lo que vendía por día cuando tenía stock x precio de venta. Cuenta solo los días que la app anotó.</div></div>` : '';
    const boton = n ? `<button type="button" class="btn btn-secondary btn-sm pc-reloj-excel" onclick="event.stopPropagation(); exportarPerdidasExcel()" title="Baja un Excel con los productos, los días sin stock y la facturación perdida">${iconoSvg('excel', 16)}Exportar a Excel</button>` : '';
    const botones = `<div class="pc-reloj-botones">${n ? `<button type="button" class="btn btn-secondary btn-sm" onclick="event.stopPropagation(); alternarDetalleReloj(this)">${relojDetalleAbierto ? 'Ocultar el detalle' : 'Ver el detalle'}</button>${boton}` : ''}</div>`;
    return `<div class="pc-reloj pc-banner${relojDetalleAbierto ? ' detalle-abierto' : ''}" id="relojPerdidas" aria-label="Facturación perdida por quiebres, ${escapeHtml(r.rango.titulo)}">
        <span class="pc-reloj-esfera-caja">${esfera}</span>
        <div class="pc-banner-text">
            <div class="pc-banner-titulo">Facturación perdida por quiebres, ${escapeHtml(r.rango.titulo)}</div>
            <div class="pc-reloj-monto${n && r.hayPrecios ? ' pc-reloj-mala' : ''}">${escapeHtml(monto)}</div>
            <div class="pc-banner-sub">${escapeHtml(sub)}</div>
        </div>${botones}${htmlMesesReloj()}${htmlEvolucionQuiebres(r.rango)}${lista}
    </div>`;
}

function renderizarPanelColecta() {
    olvidarPlan();
    const cont = document.getElementById('panelColecta');
    if (!cont) return;
    if (!itemsData || itemsData.length === 0) {
        cont.style.display = 'none';
        return;
    }
    const g = clasificarItemsPanel(itemsData);
    const abierta = proximaColecta ? !!textoCuentaRegresiva(proximaColecta.limite_edicion) : false;
    const colAbierta = colectaAbiertaVigente();
    const hayColectas = (colectasData || []).length > 0;
    const maxFilas = 8;

    // Qué hacer hoy: lo que el plan pide sumar ahora (urgentes primero). Lo que ya va en una colecta y el plan no pide más no es tarea de hoy:
    // si igual se queda sin stock antes de que entre, va aparte como aviso (eso no se arregla sumando unidades).
    const plan = planActual();
    const fechaPlan = n => n === null || n === undefined || !plan.hoy ? '' : fechaDeProyeccion(n, plan.hoy.hoy);
    const retiroSig = plan.sig ? fechaDeProyeccion(plan.sig.retiro, plan.sig.hoy) : '';
    const candidatos = g.urgentes.slice().sort((a, b) => (a.days_left || 0) - (b.days_left || 0)).map(it => ({ it, urgente: true }))
        .concat(g.pronto.slice().sort((a, b) => (a.days_left || 0) - (b.days_left || 0)).map(it => ({ it, urgente: false })));
    const enColectaIds = new Set(g.enColecta.map(it => it.id));
    const hacer = candidatos.filter(x => faltaHoy(x.it) > 0 || unidadesPlanHoy(x.it) === null || (!enColectaIds.has(x.it.id) && !(x.it.total_incoming > 0)));
    const antesDeEntrar = candidatos.filter(x => !hacer.includes(x) && x.urgente).concat(g.esperan.map(it => ({ it, urgente: true })));
    let htmlHacer;
    if (hacer.length === 0) {
        htmlHacer = '<div class="pc-vacio">Hoy no tenés nada pendiente: lo que falta ya va en las colectas del plan.</div>';
    } else {
        htmlHacer = hacer.slice(0, maxFilas).map(({ it, urgente }) => {
            const u = faltaHoy(it), us = unidadesPlanSiguiente(it), sinPlan = unidadesPlanHoy(it) === null;
            const resto = us > 0 && retiroSig ? ` <span class="pc-fila-resto">(el resto, ${escapeHtml(us)} u., en la siguiente del ${escapeHtml(retiroSig)})</span>` : '';
            let derecha;
            if (u > 0) derecha = colAbierta
                ? `Agregar ${escapeHtml(u)} u. a la colecta del ${escapeHtml(formatearFechaCorta(colAbierta.fecha_retiro))}${resto} <button type="button" class="pc-btn-sumar" onclick="event.stopPropagation(); sumarAColectaAbierta(${Number(it.id)})">Agregar</button>`
                : (sinPlan || !plan.hoy || plan.hoy.retiro === null ? `Mandar ${escapeHtml(u)} u. en la próxima colecta` : `Mandar ${escapeHtml(u)} u. en la colecta del ${escapeHtml(fechaPlan(plan.hoy.retiro))}${resto}`);
            else derecha = us > 0 && retiroSig ? `Mandar ${escapeHtml(us)} u. en la colecta del ${escapeHtml(retiroSig)}` : 'Revisar';
            return filaConBarra(it, {
                icono: iconoSvg(urgente ? 'alerta' : 'reloj', 15).replace('margin-right: 4px;', 'margin-right: 6px;'),
                derecha: derecha,
                dias: it.current_stock > 0 ? it.days_left : 0,
                claseBarra: urgente ? 'pc-fill-danger' : 'pc-fill-warn',
                nota: it.current_stock > 0
                    ? `Te alcanza para ${Math.round(it.days_left || 0)} ${Math.round(it.days_left || 0) === 1 ? 'día' : 'días'}. Objetivo: ${escapeHtml(it.target_stock_days)} días.`
                    : `Sin stock hoy. Objetivo: ${escapeHtml(it.target_stock_days)} días.`
            });
        }).join('');
        if (hacer.length > maxFilas) {
            htmlHacer += `<div class="pc-mas">Y ${hacer.length - maxFilas} más. <a onclick="irAEstado('action_required')">Verlos en la lista completa</a></div>`;
        }
    }
    const htmlAntesDeEntrar = antesDeEntrar.length === 0 ? '' : seccionPanel(
        'Ya van en una colecta, pero se quedan sin stock antes de que entre',
        antesDeEntrar.map(({ it }) => {
            const col = colectaConItem(it) || colAbierta;
            const us = unidadesPlanSiguiente(it);
            return filaConBarra(it, {
                icono: iconoSvg('alerta', 15).replace('margin-right: 4px;', 'margin-right: 6px;'),
                derecha: col ? `Va en la colecta del ${escapeHtml(formatearFechaCorta(col.fecha_retiro))}` : 'Ya va en una colecta',
                claseDerecha: 'pc-texto-info',
                dias: it.current_stock > 0 ? it.days_left : 0,
                claseBarra: 'pc-fill-danger',
                nota: `Te alcanza para ${Math.round(it.days_left || 0)} ${Math.round(it.days_left || 0) === 1 ? 'día' : 'días'} y la colecta entra después: esos días no se arreglan sumando unidades.` +
                    (us > 0 && retiroSig ? ` Lo que falta para tu objetivo (${us} u.) va en la colecta siguiente del ${retiroSig}.` : '')
            });
        }).join(''), antesDeEntrar.length);

    // Ya en la colecta, pero se manda de más: conviene sacar
    const deMasEnColecta = g.enColecta.filter(it => it.exceso_colecta);
    const htmlSacar = deMasEnColecta.length === 0 ? '' : seccionPanel(
        'Colecta con exceso: conviene sacar unidades',
        deMasEnColecta.map(it => filaConBarra(it, {
            icono: iconoSvg('alerta', 15).replace('margin-right: 4px;', 'margin-right: 6px;'),
            derecha: `Sacá ${escapeHtml(it.exceso_colecta.sacar)} u. de la colecta${colectaConItem(it) ? ` <button type="button" class="pc-btn-sacar" onclick="event.stopPropagation(); sacarDeColecta(${Number(it.id)})">Sacar</button>` : ''}`,
            claseDerecha: 'pc-sacar-txt',
            dias: it.cobertura_post_colecta,
            claseBarra: 'pc-fill-sacar',
            nota: `Con ${escapeHtml(it.exceso_colecta.en_colecta)} u. cubrís ${Math.round(it.cobertura_post_colecta || 0)} días y tu objetivo es ${escapeHtml(it.target_stock_days)}. Con ${escapeHtml(it.exceso_colecta.recomendado)} u. alcanza. ${colectaConItem(it) ? 'Todavía se puede cambiar.' : 'Esa colecta ya no se puede cambiar desde acá.'}`
        })).join(''), deMasEnColecta.length, 'pc-sacar-seccion');

    // Ya en la colecta, pero conviene ajustar
    // Mide contra el plan, no contra los días objetivo completos: si la colecta ya lleva lo que el plan pide hasta que entra la siguiente,
    // está bien (el resto va en la siguiente) y no se avisa. Sin ritmo de venta queda el aviso del servidor.
    const enHacer = new Set(hacer.map(x => x.it.id));
    const cortos = g.enColecta.filter(it => {
        if (enHacer.has(it.id)) return false;
        const u = unidadesPlanHoy(it);
        return u === null ? !!it.aviso_ajuste_units : u > 0;
    });
    const htmlAjustar = cortos.length === 0 ? '' : seccionPanel(
        'Ya en tu colecta, pero conviene ajustar',
        cortos.map(it => filaConBarra(it, {
            icono: iconoSvg('bombilla', 15).replace('margin-right: 4px;', 'margin-right: 6px;'),
            derecha: unidadesPlanHoy(it) === null
                ? `Con ${escapeHtml(it.in_preparation_stock)} u. cubrís ${Math.round(it.cobertura_post_colecta || 0)} días: convendría ${escapeHtml(it.aviso_ajuste_units)}`
                : `Con ${escapeHtml(it.in_preparation_stock)} u. no llega a la colecta siguiente${retiroSig ? ' (' + escapeHtml(retiroSig) + ')' : ''}: sumá ${escapeHtml(unidadesPlanHoy(it))} u.`,
            dias: it.cobertura_post_colecta,
            claseBarra: 'pc-fill-good',
            nota: hayColectas
                ? (colAbierta ? `Todavía podés ajustarlo en la colecta del ${escapeHtml(formatearFechaCorta(colAbierta.fecha_retiro))}.` : 'Esas colectas ya no se pueden cambiar: ajustalo en la siguiente.')
                : (abierta ? 'Todavía podés ajustarlo.' : 'Esta colecta ya no se puede cambiar: ajustalo en la siguiente.')
        })).join(''), cortos.length);

    // Tienen de más
    const deMas = g.deMas.slice().sort((a, b) => (b.covered_days_left || 0) - (a.covered_days_left || 0));
    const htmlDeMas = deMas.length === 0 ? '' : seccionPanel(
        'Artículos con stock suficiente',
        deMas.map(it => filaConBarra(it, {
            icono: iconoSvg('capas', 15).replace('margin-right: 4px;', 'margin-right: 6px;'),
            derecha: etiquetaStockSuficiente(it),
            claseDerecha: 'pc-texto-info',
            dias: it.covered_days_left,
            claseBarra: 'pc-fill-info',
            nota: `Objetivo: ${escapeHtml(it.target_stock_days)} días.`
        })).join(''), deMas.length);

    // Las dos donas van en la misma tarjeta, separadas al medio; el detalle del índice queda debajo, a todo el ancho.
    const donaIndice = tarjetaIndiceQuiebres();
    cont.innerHTML = htmlAvisoEnviosVencidos()
        + tarjetaRelojPerdidas()
        + `<div class="pc-hero-par">${tarjetaEstadoGeneral(g, itemsData.length - g.pausados.length)}${donaIndice}</div>`
        + detalleIndiceQuiebres
        + tarjetaColectaAutomatica()
        + tarjetaEquilibrio()
        + htmlSacar
        + seccionPanel('Qué hacer hoy', htmlHacer, hacer.length)
        + htmlAntesDeEntrar
        + htmlAjustar
        + htmlDeMas;
    cont.style.display = 'flex';
    guardarIndiceDelDia();
    mostrarAvisosEmergentes();

    // Pestaña Colectas: calendario y colectas armadas (o la tarjeta de lo que está en preparación).
    const contColectas = document.getElementById('panelColectasTab');
    if (contColectas) {
        const tarjetaPreparacion = hayColectas ? '' : tarjetaColecta(g.enColecta);
        const sinColectas = !hayColectas && !tarjetaPreparacion
            ? '<div class="pc-sin-colectas">No hay colectas programadas.</div>' : '';
        contColectas.innerHTML = htmlAvisoEnviosVencidos()
            + (hayColectas ? calendarioColectas(colectasEfectivas()) + colectasData.map(tarjetaDeColecta).join('') : tarjetaPreparacion)
            + sinColectas + htmlColectasRecibidas();
    }
    const nCol = document.getElementById('tabContColectas');
    if (nCol) nCol.textContent = hayColectas ? String(colectasData.length) : '';
    const nProd = document.getElementById('tabContProductos');
    if (nProd) nProd.textContent = String(itemsData.length);

    // La cuenta regresiva se refresca sola cada minuto.
    if (!panelColectaTimer) {
        panelColectaTimer = setInterval(renderizarPanelColecta, 60000);
    }
}

// ── Motor de cálculo de quiebre y semáforos ────────────────────────
function recalcularTodo() {
    const today = new Date();

    itemsData.forEach(it => {
        const stock = it.current_stock;
        const inProcess = it.in_process_stock || 0;
        const inPrep = it.in_preparation_stock || 0;
        const inTransit = it.in_transit_stock || 0;
        const totalIncoming = inProcess + inPrep + inTransit;
        const totalCoveredStock = stock + totalIncoming;

        const vpd = it.vpd;
        const prep = it.lead_time_days || 5;       // Tiempo para preparar/empaquetar
        const transit = it.transit_delay_days || 2; // Demora del flete / camión
        const buffer = it.buffer_days || 2;        // Colchón de seguridad
        const totalAdvance = prep + transit + buffer;

        if (vpd > 0) {
            it.days_left = Math.round((stock / vpd) * 10) / 10;
            const coveredDays = Math.round((totalCoveredStock / vpd) * 10) / 10;
            it.covered_days_left = coveredDays;

            // Fecha estimada de quiebre
            const stockoutDate = new Date(today);
            stockoutDate.setDate(stockoutDate.getDate() + Math.floor(it.days_left));
            it.stockout_date = stockoutDate.toISOString().split('T')[0];

            // Días hasta tener que empezar a preparar el pedido
            const daysToDeadline = it.days_left - totalAdvance;
            it.days_to_deadline = daysToDeadline;
            it.is_overdue = (stock <= 0 || daysToDeadline <= 0);

            // La fecha para pedir NUNCA puede ser en el pasado
            // Si el producto ya venció o está en quiebre, la fecha de acción es HOY
            const deadlineDate = new Date(today);
            if (daysToDeadline > 0) {
                deadlineDate.setDate(deadlineDate.getDate() + Math.floor(daysToDeadline));
            }
            it.reorder_deadline_date = deadlineDate.toISOString().split('T')[0];

            // Semáforo inteligente considerando mercadería entrante (en recepción Full, en tránsito o en preparación)
            if (stock <= 0) {
                if (inProcess > 0) {
                    it.status = 'in_reception';
                } else if (inTransit > 0) {
                    it.status = 'in_transit';
                } else if (inPrep > 0) {
                    it.status = 'in_preparation';
                } else {
                    it.status = 'out_of_stock';
                }
            } else if (inProcess > 0 && (stock + inProcess) / Math.max(vpd, 0.01) > (prep + transit)) {
                it.status = 'in_reception';
            } else if (inTransit > 0 && (stock + inProcess + inTransit) / Math.max(vpd, 0.01) > (prep + transit)) {
                it.status = 'in_transit';
            } else if (inPrep > 0) {
                it.status = 'in_preparation';
            } else if (it.days_left <= (prep + transit)) {
                it.status = 'critical';
            } else if (it.days_left <= totalAdvance) {
                it.status = 'warning';
            } else {
                it.status = 'ok';
            }

            // Unidades sugeridas para reponer restando lo que ya viene en camino o en recepción
            const targetDays = it.target_stock_days || 30;
            it.suggested_units = Math.max(0, Math.round((targetDays * vpd) - totalCoveredStock));
        } else {
            it.days_left = 999;
            it.covered_days_left = 999;
            it.days_to_deadline = 999;
            it.is_overdue = false;
            it.stockout_date = null;
            it.reorder_deadline_date = null;
            it.suggested_units = 0;
            if (stock <= 0) {
                if (inProcess > 0) it.status = 'in_reception';
                else if (inTransit > 0) it.status = 'in_transit';
                else if (inPrep > 0) it.status = 'in_preparation';
                else it.status = 'out_of_stock';
            } else {
                it.status = 'ok';
            }
        }

        // Publicación pausada en ML: no vende, no es una urgencia. Se muestra aparte y sin rojo.
        if (it.pausado) {
            it.status_calculado = it.status;
            it.status = 'paused';
            it.is_overdue = false;
        }
    });

    unificarEstadoConRegla();
    actualizarMetricas();
    renderizarWidgetAlertas();
    renderizarTabla();

    // Evaluar y disparar notificación nativa de pantalla si corresponde
    if (window.EnvioBotNotif && window.EnvioBotNotif.checkAuto) {
        window.EnvioBotNotif.checkAuto(itemsData);
    }
}

// Pasa el estado de cada producto a la regla única de "hay que mandar hoy" (calcularIndiceQuiebres), para que las tarjetas de arriba,
// los chips de la tabla, el widget de alertas y los filtros digan lo mismo que las donas: 'rojo' -> Crítico (Sin stock si ya está en 0),
// 'sumar' -> Preparar, y lo que no hace falta hoy deja de figurar como Crítico/Preparar. Los productos sin ritmo de venta no están en
// el índice y quedan con el estado de siempre.
function unificarEstadoConRegla() {
    const mapa = accionHoyPorProducto();
    (itemsData || []).forEach(function (it) {
        if (it.pausado) return;
        const a = mapa[it.id];
        if (!a) return;
        const sinStock = (Number(it.current_stock) || 0) <= 0;
        if (a === 'rojo') it.status = sinStock ? 'out_of_stock' : 'critical';
        else if (a === 'sumar') it.status = sinStock ? 'out_of_stock' : 'warning';
        else if (a === 'espera') it.status = sinStock ? 'out_of_stock' : 'in_preparation';   // ya va en una colecta: no se pide nada
        else if ((it.status === 'warning' || it.status === 'critical') ) it.status = 'ok';
        else if (it.status === 'out_of_stock' && !sinStock) it.status = 'ok';
    });
}

// Resumen de lo que hay en Full, con lo que Mercado Libre informa de cada publicación.
function renderizarResumenPublicaciones() {
    const cont = document.getElementById('resumenPublicaciones');
    if (!cont) return;
    const total = itemsData.length;
    const pausados = itemsData.filter(it => it.pausado || it.pausa_por_quiebre).length;
    const activos = total - pausados;
    let pubs = 0, pubsPausadas = 0, clasica = 0, premium = 0, catalogo = 0;
    itemsData.forEach(it => (it.channels || []).forEach(ch => {
        pubs++;
        if ((ch.status || 'active') !== 'active') pubsPausadas++;
        if (ch.is_catalog) catalogo++;
        else if (ch.listing_type === 'gold_pro') premium++;
        else clasica++;
    }));
    const unidades = itemsData.reduce((a, it) => a + (it.current_stock || 0), 0);
    const noDisp = itemsData.reduce((a, it) => a + (it.not_available_stock || 0), 0);
    const sinStockActivos = itemsData.filter(it => !it.pausado && !it.pausa_por_quiebre && (it.current_stock || 0) <= 0).length;
    const pausadosConStock = itemsData.filter(it => it.pausado && (it.current_stock || 0) > 0).length;
    const dato = function (valor, texto, filtro, extra) {
        const clic = filtro ? ` onclick="irAEstado('${filtro}')" style="cursor: pointer;"` : '';
        return `<div class="rp-dato${extra || ''}"${clic}><b>${valor}</b><span>${texto}</span></div>`;
    };
    cont.innerHTML =
        dato(total, 'artículos en Full', 'all') +
        dato(activos, 'activos', '') +
        dato(pausados, 'pausados', 'paused', pausados > 0 ? ' rp-pausado' : '') +
        dato(pubs, `publicaciones (${clasica} clásicas, ${premium} premium, ${catalogo} catálogo)`, '') +
        (pubsPausadas > 0 ? dato(pubsPausadas, 'publicaciones pausadas', '') : '') +
        dato(unidades.toLocaleString('es-AR'), 'unidades en Full', '') +
        (noDisp > 0 ? dato(noDisp.toLocaleString('es-AR'), 'no disponibles (dañadas, en revisión o en traslado)', '') : '') +
        (sinStockActivos > 0 ? dato(sinStockActivos, 'activos sin stock', 'critical') : '') +
        (pausadosConStock > 0 ? dato(pausadosConStock, 'pausados con stock parado en Full', 'paused') : '');
}

// Filtros del listado, con cuántos productos hay en cada uno.
const FILTROS_LISTADO = [
    { clave: 'all', texto: 'Todos' },
    { clave: 'action_required', texto: 'Requieren colecta' },
    { clave: 'in_process', texto: 'En camino o preparación' },
    { clave: 'ok', texto: 'Stock óptimo' },
    { clave: 'paused', texto: 'Pausados en ML' }
];

function pasaFiltroListado(it, filtro) {
    if (filtro === 'all') return true;
    if (filtro === 'grupo') return idsFiltroGrupo.has(String(it.id));
    if (String(filtro).indexOf('col:') === 0) return colectasDeItem(it).some(x => String(x.colecta.id) === String(filtro).slice(4));
    if (filtro === 'action_required') return !it.pausado && requiereColectaHoy(it);
    if (filtro === 'in_process') return it.status === 'in_preparation' || it.status === 'in_transit' || it.status === 'in_reception';
    if (filtro === 'critical') return !it.pausado && (it.status === 'critical' || it.status === 'out_of_stock' || it.current_stock <= 0);
    if (filtro === 'paused') return it.status === 'paused' || it.pausa_por_quiebre;
    return it.status === filtro;
}

function renderizarFiltrosListado() {
    const cont = document.getElementById('filtrosListado');
    if (!cont) return;
    const filtros = FILTROS_LISTADO.concat((colectasData || []).map(function (c) {
        return { clave: 'col:' + c.id, texto: 'Colecta ' + numeroColecta(c) };
    }));
    const selector = document.getElementById('filterStatusSelect');
    if (selector) {
        Array.prototype.slice.call(selector.querySelectorAll('option[data-colecta]')).forEach(o => o.remove());
        (colectasData || []).forEach(function (c) {
            const o = document.createElement('option');
            o.value = 'col:' + c.id;
            o.setAttribute('data-colecta', '1');
            o.textContent = 'Colecta ' + numeroColecta(c);
            selector.appendChild(o);
        });
        selector.value = currentFilter;
    }
    cont.innerHTML = filtros.map(function (f) {
        const n = itemsData.filter(it => pasaFiltroListado(it, f.clave)).length;
        return '<button type="button" class="chip-filtro' + (currentFilter === f.clave ? ' chip-filtro-activo' : '') + '" onclick="onFilterChange(\'' + f.clave + '\')">' +
            escapeHtml(f.texto) + ' <b>' + n + '</b></button>';
    }).join('');
}

function actualizarMetricas() {
    let ok = 0, warn = 0, crit = 0, inProcess = 0, totalUnits = 0;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;

    itemsData.forEach(it => {
        if (it.pausado) return;
        if (it.status === 'ok') ok++;
        else if (it.status === 'warning') warn++;
        else if (it.status === 'in_reception' || it.status === 'in_transit' || it.status === 'in_preparation') inProcess++;
        else crit++;

        const targetDays = it.target_stock_days || wh.defaultTarget || 30;
        const totalCovered = it.current_stock + (it.in_process_stock || 0) + (it.in_transit_stock || 0) + (it.in_preparation_stock || 0);
        const faltante = Math.max(0, Math.round((targetDays * it.vpd) - totalCovered));
        if ((it.status === 'warning' || it.status === 'critical' || it.status === 'out_of_stock') && faltante > 0) {
            totalUnits += faltante;
        }
    });

    document.getElementById('statTotal').textContent = itemsData.length;
    renderizarResumenPublicaciones();
    document.getElementById('statOk').textContent = ok + inProcess;
    document.getElementById('statWarning').textContent = warn;
    document.getElementById('statCritical').textContent = crit;

    // Actualizar datos del depósito en la barra integrada
    const transitText = document.getElementById('depotTransitDaysText');
    if (transitText) transitText.textContent = `${wh.defaultTransit} días`;

    const targetText = document.getElementById('depotTargetDaysText');
    if (targetText) targetText.textContent = `${wh.defaultTarget} días`;

    // Actualizar sidebar derecho
    const sidebarDepot = document.getElementById('sidebarDepotName');
    if (sidebarDepot) sidebarDepot.textContent = wh.name;
}

// ── Widget de Alertas de Reposición (Columna Derecha) ───────────────
function renderizarWidgetAlertas() {
    const container = document.getElementById('widgetAlertContainer');
    if (!container) return;

    const criticalItems = itemsData.filter(x => x.status === 'critical' || x.status === 'out_of_stock');
    const warningItems = itemsData.filter(x => x.status === 'warning');
    const totalAccion = criticalItems.length + warningItems.length;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;

    const allNeedingAction = [...criticalItems, ...warningItems].sort((a, b) => a.days_left - b.days_left);

    if (totalAccion > 0) {
        const mostUrgent = allNeedingAction[0];
        const transit = mostUrgent.transit_delay_days || 5;
        const buffer = mostUrgent.buffer_days || 2;
        const daysToDeadline = mostUrgent.days_to_deadline !== undefined ? mostUrgent.days_to_deadline : (mostUrgent.days_left - transit - buffer);
        const roundedDays = Math.max(1, Math.round(daysToDeadline));

        const isUrgent = (mostUrgent.current_stock <= 0 || daysToDeadline <= 0);
        let askDateStr = '';
        if (mostUrgent.current_stock <= 0) {
            askDateStr = 'PEDIR HOY (Sin Stock)';
        } else if (isUrgent) {
            askDateStr = 'PEDIR HOY URGENTE';
        } else {
            askDateStr = `Pedir el ${formatearFecha(mostUrgent.reorder_deadline_date)} (en ${roundedDays} d)`;
        }

        // Banner principal claro con la fecha para pedir en MeLi
        const proximaColectaBannerHtml = `
            <div class="proxima-colecta-banner" style="border-left: 4px solid ${isUrgent ? 'var(--danger)' : 'var(--warn)'};">
                <div class="proxima-colecta-label">Día para pedir Colecta a MeLi</div>
                <div class="proxima-colecta-date" style="color: ${isUrgent ? 'var(--danger)' : 'var(--accent)'}; font-size: 19px; font-weight: 800;">
                    ${askDateStr}
                </div>
                <div class="proxima-colecta-desc">
                    ${isUrgent ? 
                        `Tenés que pedir el turno en MercadoLibre <strong>hoy</strong> para que el flete llegue antes de que se quede sin stock (${mostUrgent.title.substring(0, 30)}...).` :
                        `Generá el envío en MeLi antes del <strong>${formatearFecha(mostUrgent.reorder_deadline_date)}</strong> para que el camión descargue a tiempo.`
                    }
                </div>
            </div>
        `;

        let itemsHtml = '';
        const listaAlertas = allNeedingAction.slice(0, 4);
        listaAlertas.forEach(it => {
            const estadoTexto = it.status === 'out_of_stock' ? 'Sin stock' : (it.status === 'critical' ? 'Crítico' : 'Preparar');
            itemsHtml += `
                <div class="widget-alert-item">
                    <div class="widget-alert-item-title" title="${it.title}">${it.title}</div>
                    <div class="widget-alert-item-meta">
                        <span>${estadoTexto} · Cobertura: ${it.days_left} d</span>
                        <span style="font-weight: 700; color: var(--accent);">${it.suggested_units} un.</span>
                    </div>
                </div>
            `;
        });

        const statusClass = criticalItems.length > 0 ? 'critical' : 'warning';
        const statusTexto = criticalItems.length > 0 ? 
            `${totalAccion} publicación(es) a punto de quedarse sin stock` : 
            `${totalAccion} publicación(es) en fecha de colecta`;

        container.innerHTML = `
            ${proximaColectaBannerHtml}
            <div class="widget-alert-status ${statusClass}">
                ${statusTexto}
            </div>
            <div class="widget-alert-list">
                ${itemsHtml}
            </div>
        `;
    } else {
        container.innerHTML = `
            <div class="proxima-colecta-banner" style="border-left: 4px solid var(--good);">
                <div class="proxima-colecta-label">Día para pedir Colecta a MeLi</div>
                <div class="proxima-colecta-date" style="color: var(--good);">Sin colectas urgentes</div>
                <div class="proxima-colecta-desc">
                    El stock actual en ${wh.name} cubre la demanda de las próximas semanas con holgura.
                </div>
            </div>
            <div class="widget-alert-status ok">
                Sin alertas pendientes
            </div>
            <p style="font-size: 12px; color: var(--text2); line-height: 1.5; margin-bottom: 12px;">
                Todos los productos en ${wh.name} tienen stock suficiente.
            </p>
        `;
    }
}

// ── Navegación Rápida por Tarjetas Superiores y Resaltado ──────────
function actualizarCardsActivas(activeCardId) {
    ['statCardTotal', 'statCardOk', 'statCardWarning', 'statCardCritical'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (id === activeCardId) {
            el.classList.add('stat-active');
        } else {
            el.classList.remove('stat-active');
        }
    });
}

function irAQuiebreInminente() {
    mostrarPestana('productos');
    actualizarCardsActivas('statCardCritical');

    // 1. Filtrar por crítico / sin stock
    currentFilter = 'critical';
    const filterSelect = document.getElementById('filterStatusSelect');
    if (filterSelect) filterSelect.value = 'critical';

    // 2. Limpiar búsqueda para asegurar visibilidad del artículo crítico
    currentSearch = '';
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    // 3. Ordenar por días restantes (ascendente) para que el más urgente quede al inicio
    currentSortColumn = 'days_left';
    currentSortOrder = 'asc';

    // 4. Renderizar la tabla con este filtro
    renderizarTabla();

    // 5. Encontrar el artículo con mayor urgencia (sin stock o quiebre inminente)
    const critItems = itemsData.filter(it => !it.pausado && (it.status === 'critical' || it.status === 'out_of_stock' || it.current_stock <= 0));
    critItems.sort((a, b) => {
        const daysA = a.days_left !== undefined ? a.days_left : 999;
        const daysB = b.days_left !== undefined ? b.days_left : 999;
        return daysA - daysB;
    });

    const targetItem = critItems[0];

    // 6. Hacer scroll suave hacia ese artículo y resaltarlo con destello dorado
    setTimeout(() => {
        if (targetItem) {
            const rowEl = document.getElementById(`stock_row_${targetItem.id}`);
            if (rowEl) {
                rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                rowEl.classList.remove('row-highlight');
                void rowEl.offsetWidth; // Forzar reflow para reiniciar animación
                rowEl.classList.add('row-highlight');
                return;
            }
        }
        const tableCard = document.getElementById('cardStockPrincipal');
        if (tableCard) tableCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
}

function irAEstado(estado) {
    mostrarPestana('productos');
    if (estado === 'critical') {
        irAQuiebreInminente();
        return;
    }

    const cardMap = {
        'all': 'statCardTotal',
        'ok': 'statCardOk',
        'warning': 'statCardWarning',
        'critical': 'statCardCritical'
    };
    actualizarCardsActivas(cardMap[estado] || null);

    currentFilter = estado;
    const filterSelect = document.getElementById('filterStatusSelect');
    if (filterSelect) filterSelect.value = estado;

    renderizarTabla();

    setTimeout(() => {
        if (estado === 'warning') {
            const warnItem = itemsData.find(it => it.status === 'warning');
            if (warnItem) {
                const rowEl = document.getElementById(`stock_row_${warnItem.id}`);
                if (rowEl) {
                    rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    rowEl.classList.remove('row-highlight');
                    void rowEl.offsetWidth;
                    rowEl.classList.add('row-highlight');
                    return;
                }
            }
        }
        const tableCard = document.getElementById('cardStockPrincipal');
        if (tableCard) tableCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
}

function abrirModalColectaConItem(id) {
    abrirModalColecta(id);
}

// Exponer globalmente para eventos en HTML inline
window.actualizarCardsActivas = actualizarCardsActivas;
window.irAQuiebreInminente = irAQuiebreInminente;
window.irAEstado = irAEstado;
window.abrirModalColectaConItem = abrirModalColectaConItem;

// ── Estado y Lógica de Ordenamiento de Columnas ───────────────────
let currentSortColumn = 'days_left';
let currentSortOrder = 'asc';

// Lo que Mercado Libre informa del producto: ritmo de los últimos 30 días, el de la última semana y lo que recomienda reponer.
function celdaRitmoML(it) {
    const m = it.ml_ritmo;
    if (!m) return '<span style="color: var(--text2);" title="Mercado Libre todavía no informó datos de este producto">-</span>';
    const dec = n => (Math.round(n * 10) / 10).toLocaleString('es-AR');
    const urgencias = { THIS_WEEK: 'esta semana', NEXT_WEEK: 'la semana próxima', IN_TWO_WEEKS: 'en dos semanas', NO_URGENCY: 'sin urgencia', EXCEDENT: 'tenés de más' };
    const semanas = (m.semanas || []).map(dec).join(' · ');
    const detalle = 'Según Mercado Libre: ' + dec(m.vpd_30) + ' u. por día en los últimos 30 días. Por semana (de la más nueva a la más vieja): ' + semanas + ' u. por día.' +
        (m.sugerido ? ' ML recomienda reponer ' + m.sugerido + ' u.' : '') + (m.urgencia ? ' Urgencia: ' + (urgencias[m.urgencia] || m.urgencia) + '.' : '');
    return '<span title="' + escapeHtml(detalle) + '">' + dec(m.vpd_30) + ' un./d' +
        (m.vpd_ultima_semana !== null && m.vpd_ultima_semana !== undefined ? '<br><small style="color: var(--text2);">últ. sem. ' + dec(m.vpd_ultima_semana) + '</small>' : '') + '</span>';
}

function ordenarPor(columna) {
    if (currentSortColumn === columna) {
        currentSortOrder = currentSortOrder === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = columna;
        // Orden predeterminado según el tipo de columna
        currentSortOrder = (columna === 'title') ? 'asc' : 'asc';
    }
    actualizarIconosOrden();
    renderizarTabla();
}

function actualizarIconosOrden() {
    const cols = ['title', 'current_stock', 'vpd', 'ml_vpd', 'days_left', 'stockout_date', 'reorder_deadline_date', 'target_stock_days', 'status'];
    cols.forEach(col => {
        const icon = document.getElementById(`sort-icon-${col}`);
        if (!icon) return;
        if (col === currentSortColumn) {
            icon.className = 'sort-icon active';
            icon.textContent = currentSortOrder === 'asc' ? '▲' : '▼';
        } else {
            icon.className = 'sort-icon';
            icon.textContent = '↕';
        }
    });
}

// ── Renderizado de la Tabla Principal (Estilo Sobrio y Despojado) ─
function renderizarTabla() {
    actualizarIconosOrden();
    const tbody = document.getElementById('stockTableBody');
    tbody.innerHTML = '';

    const filtrados = itemsData.filter(it => {
        const matchSearch = !currentSearch ||
            it.title.toLowerCase().includes(currentSearch) ||
            (it.sku && it.sku.toLowerCase().includes(currentSearch)) ||
            it.item_id.toLowerCase().includes(currentSearch);
        return matchSearch && pasaFiltroListado(it, currentFilter);
    });

    renderizarFiltrosListado();
    const contador = document.getElementById('contadorListado');
    if (contador) {
        contador.innerHTML = filtrados.length === itemsData.length
            ? 'Mostrando los ' + itemsData.length + ' productos'
            : 'Mostrando ' + filtrados.length + ' de ' + itemsData.length + ' productos. <a href="#" onclick="event.preventDefault(); verTodosLosProductos();">Ver todos</a>';
    }

    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 30px; color: var(--text2);">No hay publicaciones con los filtros seleccionados.</td></tr>';
        return;
    }

    // Ordenamiento por columna activa
    filtrados.sort((a, b) => {
        let valA, valB;
        if (currentSortColumn === 'title') {
            valA = (a.title || a.sku || '').toLowerCase();
            valB = (b.title || b.sku || '').toLowerCase();
            const cmp = valA.localeCompare(valB);
            return currentSortOrder === 'asc' ? cmp : -cmp;
        } else if (currentSortColumn === 'current_stock') {
            valA = Number(a.current_stock !== undefined ? a.current_stock : 0);
            valB = Number(b.current_stock !== undefined ? b.current_stock : 0);
        } else if (currentSortColumn === 'vpd') {
            valA = Number(a.vpd !== undefined ? a.vpd : 0);
            valB = Number(b.vpd !== undefined ? b.vpd : 0);
        } else if (currentSortColumn === 'ml_vpd') {
            valA = a.ml_ritmo ? a.ml_ritmo.vpd_30 : -1;
            valB = b.ml_ritmo ? b.ml_ritmo.vpd_30 : -1;
        } else if (currentSortColumn === 'days_left') {
            valA = Number(a.days_left !== undefined ? a.days_left : 999);
            valB = Number(b.days_left !== undefined ? b.days_left : 999);
        } else if (currentSortColumn === 'stockout_date') {
            valA = a.current_stock <= 0 ? '0000-00-00' : (a.stockout_date || '9999-99-99');
            valB = b.current_stock <= 0 ? '0000-00-00' : (b.stockout_date || '9999-99-99');
            const cmp = valA.localeCompare(valB);
            return currentSortOrder === 'asc' ? cmp : -cmp;
        } else if (currentSortColumn === 'reorder_deadline_date') {
            valA = a.current_stock <= 0 ? '0000-00-00' : (a.reorder_deadline_date || '9999-99-99');
            valB = b.current_stock <= 0 ? '0000-00-00' : (b.reorder_deadline_date || '9999-99-99');
            const cmp = valA.localeCompare(valB);
            return currentSortOrder === 'asc' ? cmp : -cmp;
        } else if (currentSortColumn === 'target_stock_days') {
            valA = Number(a.target_stock_days !== undefined ? a.target_stock_days : 0);
            valB = Number(b.target_stock_days !== undefined ? b.target_stock_days : 0);
        } else if (currentSortColumn === 'status') {
            const statusOrder = { 'out_of_stock': 1, 'critical': 2, 'warning': 3, 'in_preparation': 4, 'in_transit': 5, 'in_reception': 6, 'ok': 7, 'paused': 8 };
            valA = statusOrder[a.status] || 99;
            valB = statusOrder[b.status] || 99;
        } else {
            valA = a[currentSortColumn];
            valB = b[currentSortColumn];
        }

        if (valA < valB) return currentSortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return currentSortOrder === 'asc' ? 1 : -1;
        return 0;
    });

    filtrados.forEach(it => {
        const tr = document.createElement('tr');
        tr.id = `stock_row_${it.id}`;
        tr.dataset.status = it.status;
        if (it.pausado) tr.classList.add('fila-pausada');
        tr.style.cursor = 'pointer';
        tr.onclick = (e) => {
            if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'A' && e.target.tagName !== 'BUTTON') {
                seleccionarProducto(it);
                abrirGraficoDeProducto(it.id);
            }
        };

        // Estado Sobrio (Texto limpio, sin cajas llamativas)
        let badgeHtml = '';
        const pausadaML = it.pausado || it.pausa_por_quiebre;
        if (pausadaML && (it.in_preparation_stock || 0) > 0) {
            badgeHtml = `<span class="badge badge-pausada" title="Pausada en Mercado Libre, pero tiene ${it.in_preparation_stock} un. en una colecta en preparación">Pausada en preparación</span>`;
        } else if (pausadaML && ((it.in_transit_stock || 0) + (it.in_process_stock || 0)) > 0) {
            badgeHtml = '<span class="badge badge-pausada" title="Pausada en Mercado Libre, pero tiene mercadería en camino hacia Full">Pausada, en camino</span>';
        } else if (it.pausa_por_quiebre) {
            badgeHtml = '<span class="badge badge-danger" title="Mercado Libre la pausó porque se quedó sin stock en Full y no hay colecta que la cubra">Pausada sin stock</span>';
        } else if (it.pausado) {
            badgeHtml = '<span class="badge badge-pausada" title="Esta publicación está pausada en Mercado Libre: no vende, por eso no cuenta como urgencia">Pausada en ML</span>';
        } else if (it.status === 'ok') {
            badgeHtml = '<span class="badge badge-ok">Óptimo</span>';
        } else if (it.status === 'warning') {
            badgeHtml = '<span class="badge badge-warn">Preparar</span>';
        } else if (it.status === 'critical') {
            badgeHtml = '<span class="badge badge-danger">Crítico</span>';
        } else if (it.status === 'in_preparation') {
            badgeHtml = `<span style="color: #64b5f6; font-size: 12px; font-weight: 700;" title="${it.in_preparation_stock} un. en colecta generada / en preparación en depósito">En preparación</span>`;
        } else if (it.status === 'in_transit') {
            badgeHtml = `<span style="color: #ffb74d; font-size: 12px; font-weight: 700;" title="${it.in_transit_stock} un. despachadas en camino hacia Full">En tránsito</span>`;
        } else if (it.status === 'in_reception') {
            badgeHtml = `<span style="color: #81c784; font-size: 12px; font-weight: 700;" title="${it.in_process_stock} un. en recepción en MeLi">En recepción</span>`;
        } else {
            badgeHtml = '<span class="badge badge-danger">Sin stock</span>';
        }

        const prep = it.lead_time_days || 5;
        const transit = it.transit_delay_days || 2;
        const buffer = it.buffer_days || 2;
        const totalAdvance = prep + transit + buffer;

        const diasRestantesText = it.days_left >= 900 ? 'Sin ventas' : `${it.days_left} d`;

        // FECHA DE QUIEBRE ESTIMADA (Sobria y legible)
        let quiebraElHtml = '—';
        const prepPorColecta = it.status === 'in_preparation' ? htmlPreparacionPorColecta(it) : '';
        if (it.pausado) {
            quiebraElHtml = '<span style="color: var(--text2);">Pausada</span>';
        } else if (prepPorColecta) {
            quiebraElHtml = prepPorColecta;
        } else if (it.status === 'in_preparation') {
            quiebraElHtml = `<span style="color: #64b5f6; font-weight: 600;" title="Colecta generada en depósito">+${it.in_preparation_stock} en preparación</span>`;
        } else if (it.status === 'in_transit') {
            quiebraElHtml = `<span style="color: #ffb74d; font-weight: 600;" title="Envío despachado en camino">+${it.in_transit_stock} en camino</span>`;
        } else if (it.status === 'in_reception') {
            quiebraElHtml = `<span style="color: #81c784; font-weight: 600;" title="Mercadería en depósito MeLi siendo procesada">+${it.in_process_stock} en MeLi</span>`;
        } else if (it.current_stock <= 0) {
            quiebraElHtml = '<span style="color: var(--danger); font-weight: 600;">Agotado</span>';
        } else if (it.days_left >= 900 || !it.stockout_date) {
            quiebraElHtml = '<span style="color: var(--text2);">Sin ventas</span>';
        } else {
            const quiebreFecha = formatearFecha(it.stockout_date);
            const isDanger = it.days_left <= (prep + transit);
            const color = isDanger ? 'var(--danger)' : 'var(--text)';
            quiebraElHtml = `<span style="color: ${color}; font-weight: ${isDanger ? '700' : '500'};">${quiebreFecha}</span>`;
        }

        // CUÁNDO PEDIR COLECTA EN MELI (Limpio y directo, con botón de acción)
        let fechaColectaHtml = '—';
        const colectasHtml = htmlColectasDeItem(it);
        if (colectasHtml) {
            fechaColectaHtml = colectasHtml;
        } else if (it.pausado) {
            fechaColectaHtml = '<span style="color: var(--text2);">No hace falta mientras esté pausada</span>';
        } else if (it.status === 'in_preparation') {
            fechaColectaHtml = `<span style="color: #64b5f6; font-weight: 600;" title="Colecta generada, pendiente de retiro">+${it.in_preparation_stock} un. en preparación</span>`;
        } else if (it.status === 'in_transit') {
            fechaColectaHtml = `<span style="color: #ffb74d; font-weight: 600;" title="Despacho en viaje hacia Full">+${it.in_transit_stock} un. en camino</span>`;
        } else if (it.status === 'in_reception') {
            fechaColectaHtml = `<span style="color: #81c784; font-weight: 600;" title="Pendiente de escaneo en MeLi">+${it.in_process_stock} un. en ingreso</span>`;
        } else if (it.reorder_deadline_date || it.current_stock <= 0 || it.status === 'critical' || it.status === 'out_of_stock') {
            const daysToDeadline = it.days_to_deadline !== undefined ? it.days_to_deadline : (it.days_left - totalAdvance);
            const roundedDays = Math.max(1, Math.round(daysToDeadline));

            if (it.current_stock <= 0 || it.status === 'out_of_stock') {
                fechaColectaHtml = `<div style="display: flex; align-items: center; justify-content: center; gap: 6px;"><span style="color: var(--danger); font-weight: 700;">Pedir hoy</span></div>`;
            } else if (daysToDeadline <= 0 || it.status === 'critical') {
                fechaColectaHtml = `<div style="display: flex; align-items: center; justify-content: center; gap: 6px;"><span style="color: var(--accent); font-weight: 700;">Pedir hoy</span></div>`;
            } else if (daysToDeadline <= 3 || it.status === 'warning') {
                fechaColectaHtml = `<div style="display: flex; align-items: center; justify-content: center; gap: 6px;"><span style="color: var(--text); font-weight: 600;">El ${formatearFecha(it.reorder_deadline_date)} <span style="color: var(--text2); font-weight: 400;">(${roundedDays}d)</span></span></div>`;
            } else {
                fechaColectaHtml = `<span style="color: var(--text2);">El ${formatearFecha(it.reorder_deadline_date)} <span style="font-weight: 400;">(${roundedDays}d)</span></span>`;
            }
        }

        const thumbSrc = it.thumbnail || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="%238a8d9a" stroke-width="1.5"%3E%3Crect x="3" y="3" width="18" height="18" rx="2"/%3E%3C/svg%3E';

        // Metadatos de Publicación (Limpios y despojados)
        let channelsHtml = '';
        if (it.channels && it.channels.length > 0) {
            const chItems = it.channels.map(ch => {
                const typeLabel = ch.is_catalog ? 'Catálogo' : (ch.type_label || (ch.listing_type === 'gold_pro' ? 'Premium' : 'Clásica'));
                const pausadaCh = (ch.status || 'active') !== 'active' ? ' <span class="tag-pausada">pausada</span>' : '';
                return `<a href="${ch.permalink}" target="_blank" class="channel-pill" data-cuenta-ml="${escapeHtml(it.account_nickname || '')}" onclick="event.stopPropagation();">${typeLabel}</a>${pausadaCh}`;
            });
            channelsHtml = chItems.join(' · ');
        } else if (it.permalink) {
            channelsHtml = `<a href="${it.permalink}" target="_blank" class="channel-pill" data-cuenta-ml="${escapeHtml(it.account_nickname || '')}" onclick="event.stopPropagation();">${it.item_id}</a>`;
        }

        const meliCodeText = it.inventory_id ? `<span>·</span> <span>Cód: ${datoCopiable(it.inventory_id, false)}</span>` : '';
        const meliItemLink = (it.item_id && (!it.channels || it.channels.length === 0)) ? '' : (it.item_id ? `<span>·</span> <a href="${it.permalink || `https://articulo.mercadolibre.com.ar/${it.item_id}`}" target="_blank" class="channel-pill" data-cuenta-ml="${escapeHtml(it.account_nickname || '')}" onclick="event.stopPropagation();">${it.item_id}</a>` : '');

        let incomingSummary = '';
        const incUnits = (it.in_process_stock || 0) + (it.in_transit_stock || 0) + (it.in_preparation_stock || 0);
        if (incUnits > 0) {
            incomingSummary = ` <span style="color: var(--text2); font-size: 11px;">(+${incUnits})</span>`;
        }

        tr.innerHTML = `
            <td>
                <div class="product-cell">
                    <img src="${thumbSrc}" class="product-thumb" alt="Foto">
                    <div>
                        <div class="product-title" title="${it.title}">
                            <span>${it.title}</span>${it.variation_name ? ` · <span style="color: var(--text2); font-weight: 400;">${it.variation_name}</span>` : ''}
                        </div>
                        <div class="product-meta">
                            <span>SKU: ${datoCopiable(it.sku || 'Sin SKU', true)}</span>
                            ${meliCodeText}
                            ${meliItemLink}
                            ${channelsHtml ? `<span>·</span> ${channelsHtml}` : ''}
                        </div>
                    </div>
                </div>
            </td>
            <td class="num-cell">
                <strong>${it.current_stock}</strong> un.${incomingSummary}
            </td>
            <td class="num-cell" title="${escapeHtml(it.ritmo && it.ritmo.fuente === 'limpio' ? 'Promedio de los últimos 28 días. Para planificar la colecta se usa ' + it.vpd + ' un./d, que suma un margen por lo que varía la venta de este producto.' : '')}">${it.vpd_base} un./d</td>
            <td class="num-cell">${celdaRitmoML(it)}</td>
            <td class="num-cell" style="font-weight: 600; color: ${it.days_left <= (prep + transit) ? 'var(--danger)' : 'var(--text)'};">
                ${diasRestantesText}
            </td>
            <td class="num-cell" style="white-space: nowrap;">
                ${quiebraElHtml}
            </td>
            <td class="num-cell">
                ${fechaColectaHtml}
            </td>
            <td class="num-cell" style="white-space: nowrap;">
                <span style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; white-space: nowrap;">
                    <input type="number" min="1" max="99" class="input-days-2digit" 
                           value="${it.target_stock_days}" 
                           oninput="if(this.value.length>2) this.value=this.value.slice(0,2);"
                           onchange="cambiarStockDeseado(${it.id}, this.value)"
                           title="${equilibrioDeStock(it).corto ? 'Por debajo del equilibrio (' + equilibrioDeStock(it).equilibrio + ' días): con colectas semanales te quedás sin stock unos ' + equilibrioDeStock(it).diasSinStock + ' de cada ' + equilibrioDeStock(it).equilibrio + ' días.' : 'Días de venta que querés mantener guardados en este depósito'}"${equilibrioDeStock(it).corto ? ' style="border-color: var(--warn);"' : ''}>
                    <span style="color: var(--text2); font-size: 11.5px; font-weight: 600;">d</span>
                </span>
            </td>
            <td class="num-cell">${badgeHtml}</td>
        `;
        tbody.appendChild(tr);
    });

    if (!selectedItem && filtrados.length > 0) {
        seleccionarProducto(filtrados[0]);
    }
}

function formatearFecha(dateStr) {
    if (!dateStr) return '—';
    const partes = dateStr.split('-');
    if (partes.length === 3) {
        return `${partes[2]}/${partes[1]}`;
    }
    return dateStr;
}

// ── Modificar Demora Camión (In-place) ──────────────────────────────
function cambiarDemoraCamion(id, nuevoValor) {
    const val = parseInt(nuevoValor, 10);
    if (isNaN(val) || val <= 0) return;

    const it = itemsData.find(x => x.id === id);
    if (!it) return;

    it.transit_delay_days = val;
    recalcularTodo();

    if (selectedItem && selectedItem.id === id) {
        seleccionarProducto(it);
    }

    // Persistir si hay token
    const token = getToken();
    if (token) {
        fetch(`${API_BASE}/full/items/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ lead_time_override: val })
        }).catch(e => console.error("Error guardando demora camión:", e));
    }
}

// ── Modificar Días de Stock Teórico Deseado (In-place) ───────────────
function cambiarStockDeseado(id, nuevoValor) {
    const val = parseInt(nuevoValor, 10);
    if (isNaN(val) || val <= 0) return;

    const it = itemsData.find(x => x.id === id);
    if (!it) return;

    it.target_stock_days = val;
    recalcularTodo();
    const eq = equilibrioDeStock(it);
    if (eq.corto) showToast(textoObjetivoCorto(eq), 'error', 12000);

    if (selectedItem && selectedItem.id === id) {
        seleccionarProducto(it);
    }
}

// ── Selección y Calculadora Lateral ────────────────────────────────
function seleccionarProducto(item) {
    selectedItem = item;
    const planCard = document.getElementById('restockPlannerCard');
    if (!planCard) return;

    document.getElementById('planItemTitle').textContent = item.title;
    document.getElementById('planItemSku').textContent = item.sku || item.item_id;
    document.getElementById('planStockActual').textContent = `${item.current_stock} un.`;
    document.getElementById('planVpd').textContent = `${item.vpd} un./día`;

    calcularUnidadesEnvio();
}

function calcularUnidadesEnvio() {
    if (!selectedItem) return;
    const targetDays = parseInt(document.getElementById('targetDaysSelect').value, 10) || selectedItem.target_stock_days || 30;
    const unidadesNecesarias = Math.max(0, Math.round((targetDays * selectedItem.vpd) - selectedItem.current_stock));
    document.getElementById('planSuggestedUnits').textContent = `${unidadesNecesarias} un.`;
}

// ── Sincronizar / Chequear Stock Actual ─────────────────────────────
async function sincronizarAhora() {
    const headerSyncBtn = document.getElementById('headerSyncBtn');
    const btn = document.getElementById('btnCheckStockNow');
    const syncIcon = document.getElementById('syncIcon');
    const syncText = document.getElementById('syncBtnText');

    if (btn) btn.disabled = true;
    if (syncText) syncText.textContent = 'Consultando MercadoLibre...';
    if (headerSyncBtn) {
        headerSyncBtn.textContent = 'Sincronizando...';
        headerSyncBtn.style.pointerEvents = 'none';
    }
    if (syncIcon) {
        syncIcon.style.display = 'inline-block';
        syncIcon.style.animation = 'spin 0.8s linear infinite';
    }

    const token = getToken();
    if (token) {
        try {
            await fetch(`${API_BASE}/full/sync-now`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        } catch (e) {
            console.error(e);
        }
    } else {
        // Delay simulado en demo
        await new Promise(r => setTimeout(r, 600));
    }

    if (syncIcon) syncIcon.style.animation = 'none';
    if (syncText) syncText.textContent = 'Stock Actualizado';
    if (headerSyncBtn) headerSyncBtn.textContent = 'Actualizado';

    setTimeout(() => {
        if (syncText) syncText.textContent = 'Chequear Stock Actual';
        if (headerSyncBtn) {
            headerSyncBtn.textContent = 'Sincronizar';
            headerSyncBtn.style.pointerEvents = 'auto';
        }
        if (btn) btn.disabled = false;
    }, 2500);

    cargarDatos();
    setTimeout(cargarDatos, 30000);   // la sincronización corre en segundo plano y tarda unos 30 s
}

// Fecha y hora de la última vez que se trajo el stock y las ventas desde Mercado Libre.
function mostrarUltimaSincronizacion(iso) {
    const el = document.getElementById('lastSyncText');
    if (!el) return;
    if (!iso) { el.textContent = ''; return; }
    const [f, h] = String(iso).split(' ');
    const [a, m, d] = f.split('-');
    el.textContent = `· Últ. sincronización: ${d}/${m} ${h}`;
}

// ── Filtros y Búsqueda ─────────────────────────────────────────────
function onSearchChange(val) {
    currentSearch = val.toLowerCase().trim();
    renderizarTabla();
}

function verTodosLosProductos() {
    currentSearch = '';
    const buscador = document.getElementById('searchInput');
    if (buscador) buscador.value = '';
    onFilterChange('all');
}

function onFilterChange(val) {
    currentFilter = val;
    const selector = document.getElementById('filterStatusSelect');
    if (selector) selector.value = val;
    const cardMap = {
        'all': 'statCardTotal',
        'ok': 'statCardOk',
        'warning': 'statCardWarning',
        'critical': 'statCardCritical'
    };
    actualizarCardsActivas(cardMap[val] || null);
    renderizarTabla();
}

// ── MODAL: Colectas y Envíos Inbound a Full (Etapa 2) ──────────────────
let userInboundEnabled = false;
let userIsAdmin = false;
let colectaBoxUnits = new Map(); // id -> units_per_box
let inboundShipmentsList = [];
let historialFiltro = 'vigentes';   // las entregadas no se muestran salvo que se pidan

async function verificarEstadoInboundUsuario() {
    const token = getToken();
    if (!token) return false;
    try {
        const res = await fetch(`${API_BASE}/full/inbound/status`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok) {
            userInboundEnabled = Boolean(data.has_inbound);
            userIsAdmin = Boolean(data.is_admin);
            return userInboundEnabled;
        }
    } catch (e) {
        console.warn("Aviso verificando status inbound:", e);
    }
    return false;
}

function getDiasCoberturaColecta() {
    const input = document.getElementById('colectaDiasInput');
    if (input) {
        const val = parseInt(input.value, 10);
        if (!isNaN(val) && val > 0) return val;
    }
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    return (wh && wh.defaultTarget) ? wh.defaultTarget : 15;
}

function onColectaDiasChange() {
    verificarLeadTimeMinimoColecta();
    recalcularColecta();
}

function setColectaDiasPreset(dias) {
    const input = document.getElementById('colectaDiasInput');
    if (input) {
        input.value = dias;
        onColectaDiasChange();
    }
}

function verificarLeadTimeMinimoColecta() {
    const targetDays = getDiasCoberturaColecta();
    const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
    const buffer = parseInt(document.getElementById('cfgSafetyStock')?.value, 10) || 2;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const transit = wh.defaultTransit || 3;
    const minDaysNeeded = leadTime + buffer + transit;

    const warnBanner = document.getElementById('colectaLeadTimeWarning');
    if (warnBanner) {
        if (targetDays < minDaysNeeded) {
            const elDias = document.getElementById('warnDiasElegidos');
            const elLt = document.getElementById('warnLeadTime');
            const elBuf = document.getElementById('warnBuffer');
            const elTr = document.getElementById('warnTransit');
            const elMin = document.getElementById('warnMinDias');
            if (elDias) elDias.textContent = targetDays;
            if (elLt) elLt.textContent = leadTime;
            if (elBuf) elBuf.textContent = buffer;
            if (elTr) elTr.textContent = transit;
            if (elMin) elMin.textContent = minDaysNeeded;
            warnBanner.style.display = 'block';
        } else {
            warnBanner.style.display = 'none';
        }
    }
    return minDaysNeeded;
}

function toggleColectaFullscreen() {
    const card = document.getElementById('colectaModalCard');
    const btnText = document.getElementById('btnColectaFullscreenText');
    const iconExp = document.getElementById('fsColectaIconExpand');
    const iconComp = document.getElementById('fsColectaIconCompress');
    if (!card) return;

    card.classList.toggle('modal-fullscreen');
    const isFull = card.classList.contains('modal-fullscreen');

    if (btnText) btnText.textContent = isFull ? 'Ventana normal' : 'Pantalla completa';
    if (iconExp && iconComp) {
        iconExp.style.display = isFull ? 'none' : 'inline-block';
        iconComp.style.display = isFull ? 'inline-block' : 'none';
    }
}

function toggleResumenColecta() {
    const sec = document.getElementById('colectaHeaderSummarySection');
    const btn = document.getElementById('btnToggleResumenColecta');
    if (!sec) return;

    const isHidden = sec.style.display === 'none';
    sec.style.display = isHidden ? 'block' : 'none';
    if (btn) {
        btn.textContent = isHidden ? 'Menos información' : 'Más información';
        btn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
    }
}

function calcularSugeridoColectaItem(it, daysFactor) {
    const mult = (activeColectaMultiplier && activeColectaMultiplier > 1.0) ? activeColectaMultiplier : 1.0;
    const effectiveVpd = (it.vpd || 0) * mult;
    let suggested = Math.max(0, Math.ceil((daysFactor * effectiveVpd) - (it.current_stock || 0)));
    if ((it.status === 'critical' || it.status === 'out_of_stock' || (it.current_stock || 0) <= 0) && suggested <= 0) {
        suggested = Math.max(1, Math.round(effectiveVpd * daysFactor) || 5);
    }
    return suggested;
}

function actualizarBannerModoEventoColecta() {
    const banner = document.getElementById('colectaEventoBufferBanner');
    const textEl = document.getElementById('colectaEventoNombreText');
    if (!banner) return;
    if (activeColectaMultiplier && activeColectaMultiplier > 1.0) {
        banner.style.display = 'flex';
        const pct = Math.round((activeColectaMultiplier - 1) * 100);
        if (textEl) textEl.textContent = `${activeColectaEventName || 'Mega-Evento'} (+${pct}%)`;
    } else {
        banner.style.display = 'none';
    }
}

function quitarModoEventoColecta() {
    activeColectaMultiplier = 1.0;
    activeColectaEventName = '';
    actualizarBannerModoEventoColecta();
    recalcularColecta();
    showToast("Buffer de evento desactivado. Se restauró demanda habitual.", "info");
}

async function abrirModalColecta(targetItemId = null, options = {}) {
    cerrarModalHistorialEnvios();
    const modalEdit = document.getElementById('modalEditarEnvio');
    if (modalEdit) modalEdit.style.display = 'none';
    const modal = document.getElementById('colectaModal');
    if (!modal) return;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const destText = document.getElementById('colectaDestinoText');
    if (destText) destText.textContent = wh.name;

    // Configuración de modo evento comercial
    if (options && options.multiplier) {
        activeColectaMultiplier = options.multiplier;
        activeColectaEventName = options.eventName || '';
    } else if (!options || !options.keepMultiplier) {
        activeColectaMultiplier = 1.0;
        activeColectaEventName = '';
    }
    actualizarBannerModoEventoColecta();
    reiniciarOrdenYBusquedaColecta();

    // Verificar permisos del módulo pago en backend
    await verificarEstadoInboundUsuario();

    // Cobertura del depósito activo o guardada (default 15 días)
    const targetGlobalDays = wh.defaultTarget || 15;
    const inputDias = document.getElementById('colectaDiasInput');
    if (inputDias) inputDias.value = targetGlobalDays;

    verificarLeadTimeMinimoColecta();

    // Inicializar mapa de selección y unidades por defecto
    colectaSelectedItems.clear();
    colectaBoxUnits.clear();

    const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
    const transit = wh.defaultTransit || 3;
    const daysFactor = targetGlobalDays + leadTime + transit;

    itemsData.forEach(it => {
        let suggested = calcularSugeridoColectaItem(it, daysFactor);
        const isTarget = targetItemId && (it.id === targetItemId || it.id === Number(targetItemId));
        const isUrgent = !it.pausado && (it.status === 'warning' || it.status === 'critical' || it.status === 'out_of_stock' || it.current_stock <= 0);

        // Si el artículo requiere reposición urgente o es el target, asegurar unidades positivas
        if (isUrgent || isTarget) {
            if (suggested <= 0) {
                const effectiveVpd = (it.vpd || 0) * (activeColectaMultiplier || 1.0);
                suggested = Math.max(1, Math.round(effectiveVpd * daysFactor) || 5);
            }
            colectaSelectedItems.set(it.id, suggested);
            const defaultUnitsBox = (it.units_per_box && it.units_per_box > 0) ? it.units_per_box : 0;
            colectaBoxUnits.set(it.id, defaultUnitsBox);
        } else if (suggested > 0) {
            colectaSelectedItems.set(it.id, suggested);
            const defaultUnitsBox = (it.units_per_box && it.units_per_box > 0) ? it.units_per_box : 0;
            colectaBoxUnits.set(it.id, defaultUnitsBox);
        }
    });

    // Sin evento comercial, lo que viene preseleccionado es la colecta automática: la misma lista y las mismas unidades
    // que muestra el panel (antes se calculaba aparte y no coincidían).
    if (!(options && options.multiplier)) {
        try {
            // La misma lista que se ve en pantalla: la de hoy si tiene productos; si no (o si se pidió la siguiente), la colecta siguiente.
            let auto = colectaAutomaticaVirtual();
            let esSiguiente = false;
            if ((options && options.virtual === 'siguiente') || !auto.productos) {
                const sig = colectaSiguienteVirtual();
                if (sig && sig.productos) { auto = sig; esSiguiente = true; }
            }
            colectaSelectedItems.clear();
            colectaBoxUnits.clear();
            if (esSiguiente && auto.retiroISO) colectaRetiroVirtual = auto.retiroISO;   // el retiro recomendado de esa tarjeta
            auto.filas.forEach(f => {
                colectaSelectedItems.set(f.it.id, f.unidades);
                colectaBoxUnits.set(f.it.id, (f.it.units_per_box && f.it.units_per_box > 0) ? f.it.units_per_box : 0);
            });
        } catch (e) { /* si falla, queda la selección de siempre */ }
    }

    // Asegurar que si vino un targetItemId específico esté seleccionado
    if (targetItemId) {
        const targetObj = itemsData.find(x => x.id === targetItemId || x.id === Number(targetItemId));
        if (targetObj && !colectaSelectedItems.has(targetObj.id)) {
            let suggested = calcularSugeridoColectaItem(targetObj, daysFactor);
            if (suggested <= 0) {
                const effectiveVpd = (targetObj.vpd || 0) * (activeColectaMultiplier || 1.0);
                suggested = Math.max(1, Math.round(effectiveVpd * daysFactor) || 5);
            }
            colectaSelectedItems.set(targetObj.id, suggested);
            colectaBoxUnits.set(targetObj.id, targetObj.units_per_box || 0);
        }
    }

    // Fechas estimadas dinámicas
    const today = new Date();
    const pickupDate = new Date(today);
    pickupDate.setDate(pickupDate.getDate() + Math.max(1, leadTime));
    const arrivalDate = new Date(pickupDate);
    arrivalDate.setDate(arrivalDate.getDate() + transit);

    const askEl = document.getElementById('timelineAskDate');
    const pickupEl = document.getElementById('timelinePickupDate');
    const arrivalEl = document.getElementById('timelineArrivalDate');

    if (askEl) askEl.textContent = `PEDIR HOY (${today.getDate()}/${today.getMonth() + 1})`;
    if (pickupEl) pickupEl.textContent = `Retiro: ${pickupDate.getDate()}/${pickupDate.getMonth() + 1}`;
    if (arrivalEl) arrivalEl.textContent = `Disponible Full: ${arrivalDate.getDate()}/${arrivalDate.getMonth() + 1}`;

    const fechaRetiroInput = document.getElementById('colectaFechaRetiroInput');
    if (fechaRetiroInput && colectaRetiroVirtual) {
        fechaRetiroInput.value = colectaRetiroVirtual;
        colectaRetiroVirtual = null;
    } else if (fechaRetiroInput && !fechaRetiroInput.value) {
        fechaRetiroInput.value = pickupDate.toISOString().split('T')[0];
    }

    const cartelPlanilla = document.getElementById('colectaPlanillaListo');
    if (cartelPlanilla) { cartelPlanilla.style.display = 'none'; cartelPlanilla.innerHTML = ''; }
    switchColectaTab('planificar');
    renderizarFilasColecta(targetItemId);
    modal.style.display = 'flex';

    // Cargar historial en segundo plano para badge
    cargarHistorialColectas(true);
}

function cerrarModalColecta() {
    const modal = document.getElementById('colectaModal');
    if (modal) modal.style.display = 'none';
}

function switchColectaTab(tab) {
    const tabPlan = document.getElementById('colectaTabPlanificar');
    const tabHist = document.getElementById('colectaTabHistorial');
    const btnPlan = document.getElementById('btnTabPlanificarColecta');
    const btnHist = document.getElementById('btnTabHistorialColecta');

    if (tab === 'planificar') {
        if (tabPlan) tabPlan.style.display = 'flex';
        if (tabHist) tabHist.style.display = 'none';
        if (btnPlan) {
            btnPlan.style.background = 'var(--accent)';
            btnPlan.style.color = '#111';
            btnPlan.className = 'btn btn-sm';
        }
        if (btnHist) {
            btnHist.style.background = '';
            btnHist.style.color = '';
            btnHist.className = 'btn btn-secondary btn-sm';
        }
    } else {
        if (tabPlan) tabPlan.style.display = 'none';
        if (tabHist) tabHist.style.display = 'flex';
        if (btnPlan) {
            btnPlan.style.background = '';
            btnPlan.style.color = '';
            btnPlan.className = 'btn btn-secondary btn-sm';
        }
        if (btnHist) {
            btnHist.style.background = 'var(--accent)';
            btnHist.style.color = '#111';
            btnHist.className = 'btn btn-sm';
        }
        cargarHistorialColectas();
    }
}

function recalcularColecta() {
    const targetDays = getDiasCoberturaColecta();
    const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const transit = wh.defaultTransit || 3;
    const daysFactor = targetDays + leadTime + transit;

    itemsData.forEach(it => {
        if (colectaSelectedItems.has(it.id)) {
            let suggested = calcularSugeridoColectaItem(it, daysFactor);
            colectaSelectedItems.set(it.id, suggested > 0 ? suggested : 1);
        }
    });
    renderizarFilasColecta();
}

function toggleSelectAllColecta(checked) {
    const targetDays = getDiasCoberturaColecta();
    const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const transit = wh.defaultTransit || 3;
    const daysFactor = targetDays + leadTime + transit;

    // Con una búsqueda activa, "marcar todos" toca solo los artículos que se ven.
    const hayBusqueda = !!normalizarBusquedaColecta(colectaBusqueda);
    if (hayBusqueda) {
        itemsData.filter(itemCoincideConBusquedaColecta).forEach(it => { if (!checked) colectaSelectedItems.delete(it.id); });
    } else {
        colectaSelectedItems.clear();
    }
    if (checked) {
        itemsData.filter(itemCoincideConBusquedaColecta).forEach(it => {
            let suggested = calcularSugeridoColectaItem(it, daysFactor);
            const mult = (activeColectaMultiplier && activeColectaMultiplier > 1.0) ? activeColectaMultiplier : 1.0;
            const effectiveVpd = (it.vpd || 0) * mult;
            colectaSelectedItems.set(it.id, suggested > 0 ? suggested : Math.max(1, Math.round(effectiveVpd * 7) || 1));
            if (!colectaBoxUnits.has(it.id)) {
                colectaBoxUnits.set(it.id, it.units_per_box || 0);
            }
        });
    }
    renderizarFilasColecta();
}

function toggleItemColecta(id, checked) {
    const targetDays = getDiasCoberturaColecta();
    const it = itemsData.find(x => x.id === id);
    if (!it) return;

    if (checked) {
        const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
        const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
        const transit = wh.defaultTransit || 3;
        const daysFactor = targetDays + leadTime + transit;
        let suggested = calcularSugeridoColectaItem(it, daysFactor);
        const mult = (activeColectaMultiplier && activeColectaMultiplier > 1.0) ? activeColectaMultiplier : 1.0;
        const effectiveVpd = (it.vpd || 0) * mult;
        colectaSelectedItems.set(id, suggested > 0 ? suggested : Math.max(1, Math.round(effectiveVpd * 7) || 1));
        if (!colectaBoxUnits.has(id)) colectaBoxUnits.set(id, it.units_per_box || 0);
    } else {
        colectaSelectedItems.delete(id);
    }
    actualizarTotalColecta();
    renderizarFilasColecta();
}

function cambiarUnidadesColecta(id, val) {
    const cant = Math.max(0, parseInt(val, 10) || 0);
    colectaSelectedItems.set(id, cant);
    actualizarTotalColecta();
}

// Armar colecta: búsqueda de artículos y orden por columna. Arranca por "Sin stock el":
// primero los que ya están sin stock y después los que se quedan antes.
const ORDEN_COLECTA_INICIAL = { col: 'quiebre', dir: 'asc' };
let colectaOrden = Object.assign({}, ORDEN_COLECTA_INICIAL);
let colectaBusqueda = '';

function normalizarBusquedaColecta(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function itemCoincideConBusquedaColecta(it) {
    const q = normalizarBusquedaColecta(colectaBusqueda);
    if (!q) return true;
    const texto = normalizarBusquedaColecta([it.title, it.variation_name, it.sku, it.item_id, it.inventory_id].join(' '));
    return q.split(/\s+/).every(parte => texto.indexOf(parte) !== -1);
}

function onColectaBuscar(valor) {
    colectaBusqueda = valor || '';
    renderizarFilasColecta();
}

function ordenarColectaPor(col) {
    if (colectaOrden.col === col) colectaOrden.dir = colectaOrden.dir === 'asc' ? 'desc' : 'asc';
    else colectaOrden = { col: col, dir: 'asc' };
    renderizarFilasColecta();
}

function reiniciarOrdenYBusquedaColecta() {
    colectaOrden = Object.assign({}, ORDEN_COLECTA_INICIAL);
    colectaBusqueda = '';
    const inp = document.getElementById('colectaBuscarInput');
    if (inp) inp.value = '';
}

function renderizarFilasColecta(highlightItemId = null) {
    const tbody = document.getElementById('colectaTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const targetDays = getDiasCoberturaColecta();
    const leadTime = parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 5;
    const wh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    const transit = wh.defaultTransit || 3;
    const daysFactor = targetDays + leadTime + transit;

    // Clave de cada columna. "Sin stock el": 0 = ya sin stock, 1 = tiene fecha (por días que le quedan),
    // 2 = sin ventas, 3 = pausada en Mercado Libre.
    const sinStockYa = (it) => it.status === 'out_of_stock' || it.current_stock <= 0;
    const claveQuiebre = (it) => {
        if (it.pausado) return [3, 0];
        if (sinStockYa(it)) return [0, -(Number(it.vpd) || 0)];  // entre los ya sin stock, primero los que más venden
        if (!it.stockout_date || it.days_left >= 900) return [2, 0];
        return [1, Number(it.days_left) || 0];
    };
    const sugeridoDe = (it) => calcularSugeridoColectaItem(it, daysFactor);
    const unidadesDe = (it) => colectaSelectedItems.get(it.id) !== undefined ? colectaSelectedItems.get(it.id) : sugeridoDe(it);
    const claves = {
        producto: (it) => [String(it.title || '').toLowerCase()],
        stock: (it) => [Number(it.current_stock) || 0],
        quiebre: claveQuiebre,
        vpd: (it) => [Number(it.vpd) || 0],
        sugerido: (it) => [sugeridoDe(it)],
        unidades: (it) => [unidadesDe(it)]
    };
    const clave = claves[colectaOrden.col] || claves.quiebre;
    const signo = colectaOrden.dir === 'desc' ? -1 : 1;
    const cmp = (x, y) => {
        for (let i = 0; i < Math.max(x.length, y.length); i++) {
            const a1 = x[i], b1 = y[i];
            if (a1 === b1) continue;
            if (typeof a1 === 'string') return a1.localeCompare(b1, 'es');
            return a1 < b1 ? -1 : 1;
        }
        return 0;
    };
    const visibles = itemsData.filter(itemCoincideConBusquedaColecta);
    const itemsOrdenados = [...visibles].sort((a, b) => {
        // Si vino a buscar un artículo puntual, va primero
        const isTargetA = highlightItemId && (a.id === highlightItemId || a.id === Number(highlightItemId));
        const isTargetB = highlightItemId && (b.id === highlightItemId || b.id === Number(highlightItemId));
        if (isTargetA && !isTargetB) return -1;
        if (!isTargetA && isTargetB) return 1;
        const r = cmp(clave(a), clave(b));
        if (r !== 0) return r * signo;
        return String(a.title || '').localeCompare(String(b.title || ''), 'es');
    });

    // Flechas de orden en los encabezados y cuenta de resultados
    ['producto', 'stock', 'quiebre', 'vpd', 'sugerido', 'unidades'].forEach(col => {
        const el = document.getElementById('colectaSort_' + col);
        if (!el) return;
        el.textContent = colectaOrden.col === col ? (colectaOrden.dir === 'asc' ? '↑' : '↓') : '↕';
        el.classList.toggle('colecta-sort-activa', colectaOrden.col === col);
    });
    const cuenta = document.getElementById('colectaBuscarCuenta');
    if (cuenta) cuenta.textContent = normalizarBusquedaColecta(colectaBusqueda) ? `${visibles.length} de ${itemsData.length}` : '';
    if (normalizarBusquedaColecta(colectaBusqueda) && visibles.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 28px; color: var(--text2);">No hay artículos que coincidan con la búsqueda.</td></tr>';
    }

    itemsOrdenados.forEach(it => {
        const isSelected = colectaSelectedItems.has(it.id);
        let suggested = calcularSugeridoColectaItem(it, daysFactor);
        const unitsToSend = colectaSelectedItems.get(it.id) !== undefined ? colectaSelectedItems.get(it.id) : suggested;

        // Canales badges
        let channelBadges = '';
        if (Array.isArray(it.channels) && it.channels.length > 0) {
            channelBadges = it.channels.map(ch => {
                const label = ch.type === 'clasica' ? 'Clásica' : (ch.type === 'premium' ? 'Premium' : 'Catálogo');
                return `<span class="channel-badge ${ch.type}" style="font-size: 10px; padding: 1px 5px;">${label}</span>`;
            }).join(' ');
        }

        const thumbImg = it.thumbnail 
            ? `<img src="${it.thumbnail}" alt="" style="width: 32px; height: 32px; object-fit: contain; border-radius: 4px; background: #fff; padding: 1px; border: 1px solid var(--border); flex-shrink: 0;">`
            : '';

        // Solo queda junto al nombre el aviso de pausa; el resto del estado va en la columna "Sin stock el".
        let urgenciaBadge = '';
        if (it.pausado) {
            urgenciaBadge = '<span class="badge badge-pausada" style="margin-left: 6px; font-size: 10px; padding: 1px 6px;">Pausada en ML</span>';
        }

        // Fecha en que se queda sin stock (la del panel), con los días que faltan y el color del apuro.
        let quiebreCelda;
        const sinStockYa = it.status === 'out_of_stock' || it.current_stock <= 0;
        const critico = sinStockYa || it.status === 'critical';
        const colorQuiebre = critico ? 'var(--danger)' : (it.status === 'warning' ? 'var(--accent)' : 'var(--text)');
        if (sinStockYa) {
            quiebreCelda = '<strong style="color: var(--danger);">Ya sin stock</strong>';
        } else if (!it.stockout_date || it.days_left >= 900) {
            quiebreCelda = '<span style="color: var(--text2);">Sin ventas</span>';
        } else {
            const d = Math.max(0, Math.round(it.days_left || 0));
            quiebreCelda = `<strong style="color: ${colorQuiebre};">${escapeHtml(formatearFecha(it.stockout_date))}</strong>` +
                `<div style="font-size: 11px; color: var(--text2);">${d === 0 ? 'hoy' : (d === 1 ? 'en 1 día' : 'en ' + d + ' días')}</div>`;
        }

        const isHighlighted = highlightItemId && (it.id === highlightItemId || it.id === Number(highlightItemId));
        const tr = document.createElement('tr');
        tr.id = `colecta_row_${it.id}`;
        tr.style.opacity = isSelected ? '1' : '0.65';
        if (isHighlighted) {
            tr.classList.add('row-highlight');
        }

        tr.innerHTML = `
            <td style="text-align: center; vertical-align: middle;">
                <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleItemColecta(${it.id}, this.checked)">
            </td>
            <td style="vertical-align: middle; width: 100%; max-width: 0;">
                <div style="display: flex; align-items: center; gap: 8px;">
                    ${thumbImg}
                    <div style="min-width: 0;">
                        <div style="display: flex; align-items: center; gap: 4px;">
                            <strong style="color: var(--text); font-size: 13px; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;">${it.title}</strong>
                            ${urgenciaBadge}
                        </div>
                        <div style="font-size: 11px; color: var(--text2); display: flex; align-items: center; gap: 6px; margin-top: 2px; white-space: nowrap; overflow: hidden;">
                            <span>Cód ML: <strong style="color: var(--accent);">${it.inventory_id || it.item_id}</strong></span>
                            ${it.item_id ? `<span>·</span><span style="color: var(--text2);">${it.item_id}</span>` : ''}
                            ${channelBadges ? `<span>·</span> ${channelBadges}` : ''}
                            ${it.variation_name ? `<span>· <em>${it.variation_name}</em></span>` : ''}
                        </div>
                    </div>
                </div>
            </td>
            <td style="text-align: right; vertical-align: middle;">
                <strong style="${it.current_stock <= 0 ? 'color: var(--danger);' : ''}">${it.current_stock}</strong> un.
            </td>
            <td style="text-align: right; vertical-align: middle; white-space: nowrap;">
                ${quiebreCelda}
            </td>
            <td style="text-align: right; vertical-align: middle; color: var(--text2);">
                ${it.vpd} un./d
            </td>
            <td style="text-align: right; vertical-align: middle;">
                <span style="color: ${suggested > 0 ? 'var(--accent)' : 'var(--good)'}; font-weight: 700;">${suggested}</span> un.
            </td>
            <td style="text-align: center; vertical-align: middle;">
                <input type="number" min="0" class="unit-input-colecta" 
                       value="${unitsToSend}" 
                       onchange="cambiarUnidadesColecta(${it.id}, this.value)"
                       style="width: 75px; text-align: center; font-weight: 700; ${isSelected && unitsToSend > 0 ? 'border-color: var(--accent);' : ''}">
            </td>
        `;
        tbody.appendChild(tr);
    });

    actualizarTotalColecta();

    if (highlightItemId) {
        setTimeout(() => {
            const rowEl = document.getElementById(`colecta_row_${highlightItemId}`);
            if (rowEl) {
                rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 70);
    }
}

function actualizarTotalColecta() {
    let totalUnits = 0;
    let totalSkus = 0;

    colectaSelectedItems.forEach((units) => {
        if (units > 0) {
            totalUnits += units;
            totalSkus += 1;
        }
    });

    const skusEl = document.getElementById('colectaTotalSkus');
    const unitsEl = document.getElementById('colectaTotalUnits');

    if (skusEl) skusEl.textContent = totalSkus;
    if (unitsEl) unitsEl.textContent = `${totalUnits} un.`;
}

function copiarListaColecta() {
    const wh = (WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full).name;
    let texto = `PLAN DE COLECTA ENVIOBOT FULL - ${wh.toUpperCase()}\n`;
    texto += `Fecha: ${new Date().toLocaleDateString('es-AR')}\n`;
    texto += `================================================\n`;

    let totalUnits = 0;
    itemsData.forEach(it => {
        if (colectaSelectedItems.has(it.id)) {
            const units = colectaSelectedItems.get(it.id) || 0;
            if (units > 0) {
                totalUnits += units;
                texto += `• [SKU: ${it.sku || it.item_id}] ${it.title}\n`;
                texto += `  Cant: ${units} un.\n`;
            }
        }
    });

    texto += `================================================\n`;
    texto += `TOTAL: ${totalUnits} unidades\n`;

    navigator.clipboard.writeText(texto).then(() => {
        showToast("Lista de colecta copiada al portapapeles.", "success");
    }).catch(() => {
        showToast("No se pudo copiar automáticamente.", "error");
    });
}

function exportarColectaCSV() {
    const wh = (WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full).name;
    let csv = `\uFEFFDestino,SKU,Item ID,Inventory ID,Titulo,Stock Actual Full,VPD,Unidades Despachar\n`;

    itemsData.forEach(it => {
        if (colectaSelectedItems.has(it.id)) {
            const units = colectaSelectedItems.get(it.id) || 0;
            if (units > 0) {
                csv += `"${wh}","${it.sku || ''}","${it.item_id}","${it.inventory_id || ''}","${(it.title || '').replace(/"/g, '""')}",${it.current_stock},${it.vpd},${units}\n`;
            }
        }
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `colecta_full_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Planilla de Excel de Mercado Libre ("Planificar desde Excel") completa con lo que se armó acá.
// Mercado Libre no permite crear el envío por API: se sube esta planilla en su pantalla de carga.
async function descargarPlanillaML(filas, sufijoNombre) {
    const productos = [];
    // Sin lista: lo elegido en el armado. Con lista ([{it, unidades}]): la de una tarjeta de la colecta automática.
    const elegidos = filas ? filas.map(f => [f.it, f.unidades]) : itemsData.map(it => [it, colectaSelectedItems.get(it.id) || 0]);
    elegidos.forEach(par => {
        const it = par[0], units = par[1];
        if (units > 0) {
            // ML pide UN número de publicación cuando el producto tiene varias: se toma una activa si la hay.
            const canales = it.channels || [];
            const elegido = canales.find(ch => (ch.status || 'active') === 'active') || canales[0] || null;
            productos.push({ sku: it.sku || '', inventory_id: it.inventory_id || '', publicacion: elegido ? elegido.item_id : (it.item_id || ''), unidades: units });
        }
    });
    if (productos.length === 0) {
        showToast('Elegí al menos un producto con unidades para armar la planilla.', 'error');
        return { ok: false };
    }
    try {
        const resp = await fetch(`${API_BASE}/full/inbound/planilla-ml`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ productos })
        });
        if (!resp.ok) {
            let msg = 'No se pudo armar la planilla.';
            try { msg = (await resp.json()).error || msg; } catch (e) { /* respuesta sin cuerpo */ }
            showToast(msg, 'error');
            return { ok: false };
        }
        const url = URL.createObjectURL(await resp.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = `Envio-de-stock-Full${sufijoNombre ? '-' + sufijoNombre : ''}-${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        const unidadesTotal = productos.reduce((acc, p) => acc + p.unidades, 0);
        return { ok: true, nombre: link.download, productos: productos.length, unidades: unidadesTotal };
    } catch (e) {
        showToast('Error de conexión. Probá de nuevo.', 'error');
    }
    return { ok: false };
}

// Un solo botón: baja la planilla de Mercado Libre ya completa Y abre la pantalla donde se sube. Como la pestaña de
// Mercado Libre pasa al frente, el aviso de acá deja claro qué archivo se bajó y qué hacer allá.
const URL_ML_SUBIR_PLANILLA = 'https://vendedores.mercadolibre.com.ar/shipping/import/excel/upload';
async function subirColectaAML() {
    const boton = document.getElementById('btnSubirColectaML');
    if (boton) boton.disabled = true;
    try {
        const r = await descargarPlanillaML();
        if (!r.ok) return;
        const pestana = abrirURLML(URL_ML_SUBIR_PLANILLA);
        mostrarPlanillaLista(r, !pestana);
    } finally {
        if (boton) boton.disabled = false;
    }
}
window.subirColectaAML = subirColectaAML;

function mostrarPlanillaLista(r, pestanaBloqueada) {
    const cartel = document.getElementById('colectaPlanillaListo');
    if (!cartel) return;
    cartel.style.display = 'block';
    cartel.innerHTML = `<div class="planilla-lista-titulo"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>Se descargó la planilla: ${escapeHtml(r.nombre)}</div>
        <div class="planilla-lista-sub">${escapeHtml(r.productos)} ${r.productos === 1 ? 'producto' : 'productos'}, ${escapeHtml(r.unidades)} unidades. ${pestanaBloqueada ? 'Tu navegador bloqueó la pestaña de Mercado Libre: tocá "Abrir Mercado Libre".' : (ventanasML === true ? 'Se abrió Mercado Libre en la ventana de la cuenta.' : 'Se abrió Mercado Libre en otra pestaña.')}</div>
        <ol class="planilla-lista-pasos"><li>En Mercado Libre tocá <strong>Adjuntá la planilla</strong> (o arrastrá el archivo).</li><li>Elegí <strong>${escapeHtml(r.nombre)}</strong>, que está en tus Descargas.</li><li>Revisá el plan que arma Mercado Libre y confirmalo ahí.</li></ol>
        <div class="planilla-lista-acciones"><a class="btn btn-secondary btn-sm" href="${URL_ML_SUBIR_PLANILLA}" target="_blank" rel="noopener">Abrir Mercado Libre</a><button type="button" class="btn btn-secondary btn-sm" onclick="descargarPlanillaML()">Descargar la planilla otra vez</button></div>`;
}

// ── Asistente de colectas ────────────────────────────────────────────────────────────
// Una IA que lee tus números y PROPONE; no cambia nada sola. Cada propuesta tiene su botón: aplicarla abre la colecta (o Armar colecta)
// con los cambios ya cargados y vos revisás y guardás. Mercado Libre no se toca desde acá: después queda la lista de cambios para hacer allá.
let historialAsistente = [];
let asistenteOcupado = false;
let propuestasAsistente = [];

async function iniciarAsistente() {
    if (!getToken()) return;
    try {
        const resp = await fetch(`${API_BASE}/full/asistente/estado`, { headers: { 'Authorization': `Bearer ${getToken()}` } });
        const data = await resp.json();
        const tieneModulo = userInboundEnabled || userIsAdmin;
        const boton = document.getElementById('btnAsistente');
        if (boton) boton.style.display = (data.disponible && tieneModulo) ? 'flex' : 'none';
    } catch (e) { /* sin conexión: el botón simplemente no aparece */ }
}
setTimeout(iniciarAsistente, 3000);

function alternarAsistente() {
    const panel = document.getElementById('panelAsistente');
    if (!panel) return;
    const abrir = panel.style.display === 'none';
    panel.style.display = abrir ? 'flex' : 'none';
    if (abrir) {
        if (!document.getElementById('asistenteMensajes').children.length) {
            agregarMensajeAsistente('ia', 'Hola. Puedo decirte qué conviene mandar y preparar cambios para tus colectas. Yo propongo, vos aplicás.');
        }
        const entrada = document.getElementById('asistenteEntrada');
        if (entrada) entrada.focus();
    }
}

function agregarMensajeAsistente(quien, texto, clase) {
    const caja = document.getElementById('asistenteMensajes');
    const div = document.createElement('div');
    div.className = `asistente-msg ${quien}${clase ? ' ' + clase : ''}`;
    div.textContent = texto;
    caja.appendChild(div);
    caja.scrollTop = caja.scrollHeight;
    return div;
}

function textoCambioPropuesto(c) {
    const nombre = `${c.sku || ''} ${c.titulo ? '· ' + c.titulo : ''}`.trim();
    if (c.accion === 'agregar') return `Agregar ${c.despues} u. de ${nombre}`;
    if (c.accion === 'quitar') return `Quitar ${nombre} (tenía ${c.antes} u.)`;
    return `Cambiar ${nombre}: de ${c.antes} a ${c.despues} u.`;
}

function agregarPropuestaAsistente(propuesta) {
    const indice = propuestasAsistente.push(propuesta) - 1;
    const caja = document.getElementById('asistenteMensajes');
    const div = document.createElement('div');
    div.className = 'asistente-propuesta';
    const titulo = document.createElement('h4');
    const lista = document.createElement('ul');
    if (propuesta.tipo === 'nueva') {
        titulo.textContent = 'Propuesta: colecta nueva';
        (propuesta.items || []).forEach(i => { const li = document.createElement('li'); li.textContent = `${i.unidades} u. de ${i.sku} · ${i.titulo || ''}`; lista.appendChild(li); });
    } else {
        titulo.textContent = `Propuesta: cambios en la colecta ${propuesta.codigo || ''}`.trim();
        (propuesta.cambios || []).forEach(c => { const li = document.createElement('li'); li.textContent = textoCambioPropuesto(c); lista.appendChild(li); });
    }
    div.appendChild(titulo);
    if (propuesta.motivo) { const m = document.createElement('div'); m.className = 'motivo'; m.textContent = propuesta.motivo; div.appendChild(m); }
    div.appendChild(lista);
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'btn btn-primary btn-sm';
    boton.textContent = propuesta.tipo === 'nueva' ? 'Revisar en Armar colecta' : 'Revisar y aplicar';
    boton.onclick = () => aplicarPropuestaAsistente(indice);
    div.appendChild(boton);
    caja.appendChild(div);
    caja.scrollTop = caja.scrollHeight;
}

async function preguntarAsistente(texto) {
    const entrada = document.getElementById('asistenteEntrada');
    if (entrada) entrada.value = texto;
    return enviarAsistente(null);
}

async function enviarAsistente(evento) {
    if (evento) evento.preventDefault();
    if (asistenteOcupado) return;
    const entrada = document.getElementById('asistenteEntrada');
    const mensaje = (entrada.value || '').trim();
    if (!mensaje) return;
    asistenteOcupado = true;
    document.getElementById('asistenteEnviar').disabled = true;
    document.getElementById('asistenteSugerencias').style.display = 'none';
    entrada.value = '';
    agregarMensajeAsistente('usuario', mensaje);
    const pensando = agregarMensajeAsistente('ia', 'Pensando...', 'pensando');
    try {
        const resp = await fetch(`${API_BASE}/full/asistente/colecta`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ mensaje, historial: historialAsistente })
        });
        const data = await resp.json();
        pensando.remove();
        if (!data.ok) { agregarMensajeAsistente('ia', data.error || 'No pude responder ahora.'); return; }
        agregarMensajeAsistente('ia', data.respuesta);
        (data.propuestas || []).forEach(agregarPropuestaAsistente);
        historialAsistente.push({ role: 'user', content: mensaje }, { role: 'assistant', content: data.respuesta });
        historialAsistente = historialAsistente.slice(-10);
    } catch (e) {
        pensando.remove();
        agregarMensajeAsistente('ia', 'No hay conexión con el servidor. Probá de nuevo.');
    } finally {
        asistenteOcupado = false;
        document.getElementById('asistenteEnviar').disabled = false;
    }
}

// Aplica una propuesta SOLO en pantalla: abre la colecta con los cambios cargados y el usuario revisa y guarda.
async function aplicarPropuestaAsistente(indice) {
    const p = propuestasAsistente[indice];
    if (!p) return;
    alternarAsistente();
    if (p.tipo === 'nueva') {
        await abrirModalColecta();
        colectaSelectedItems.clear();
        colectaBoxUnits.clear();
        const faltan = [];
        (p.items || []).forEach(i => {
            const it = itemsData.find(x => x.id === i.producto_id);
            if (!it) { faltan.push(i.sku); return; }
            colectaSelectedItems.set(it.id, i.unidades);
            colectaBoxUnits.set(it.id, it.units_per_box && it.units_per_box > 0 ? it.units_per_box : 0);
        });
        renderizarFilasColecta();
        actualizarTotalColecta();
        showToast(faltan.length ? `No encontré ${faltan.join(', ')} en tu lista.` : 'Revisá las cantidades y usá el botón amarillo para subir la colecta a Mercado Libre.', faltan.length ? 'error' : 'info', 5000);
        return;
    }
    await abrirModalEditarEnvio(p.shipment_id);
    if (edicionCerrada) { showToast('Esa colecta ya cerró: no se puede cambiar.', 'error'); return; }
    const fallidos = [];
    (p.cambios || []).forEach(c => {
        const clave = x => String(x.inventory_id || '') === String(c.inventory_id || '');
        const idx = itemsEnEdicion.findIndex(clave);
        if (c.accion === 'agregar') {
            if (idx >= 0) return;
            if (itemsData.find(x => x.id === c.producto_id)) agregarItemCriticoAEdicion(c.producto_id, c.despues); else fallidos.push(c.sku);
        } else if (idx < 0) {
            fallidos.push(c.sku);
        } else if (c.accion === 'cambiar') {
            onAjustarSugeridoEdicion(idx, c.despues);
        } else if (c.accion === 'quitar') {
            itemsEnEdicion.splice(idx, 1);
            renderizarItemsEdicion();
        }
    });
    showToast(fallidos.length ? `No pude aplicar: ${fallidos.join(', ')}.` : 'Cambios cargados. Revisalos y apretá Guardar cambios.', fallidos.length ? 'error' : 'info', 5000);
}
window.alternarAsistente = alternarAsistente;
window.enviarAsistente = enviarAsistente;
window.preguntarAsistente = preguntarAsistente;
window.aplicarPropuestaAsistente = aplicarPropuestaAsistente;

// ── Confirmar y Despachar Envío a Backend (Etapa 2) ───────────────────
async function confirmarDespachoColecta() {
    let totalUnits = 0;
    colectaSelectedItems.forEach(u => totalUnits += u);

    if (totalUnits === 0) {
        alert("Seleccioná al menos un producto e indicá unidades mayores a 0 para despachar.");
        return;
    }

    // Comprobar monetización: si no tiene el módulo y no es admin, abrir modal comercial
    if (!userInboundEnabled && !userIsAdmin) {
        const modalUp = document.getElementById('modalInboundUpgrade');
        if (modalUp) modalUp.style.display = 'flex';
        return;
    }

    // Usuario habilitado -> Proceder con la creación del envío
    await crearEnvioInboundBackend();
}

async function crearEnvioInboundBackend() {
    const token = getToken();
    if (!token) {
        alert("Por favor iniciá sesión para registrar la colecta.");
        return;
    }

    const itemsToSend = [];
    itemsData.forEach(it => {
        if (colectaSelectedItems.has(it.id)) {
            const units = colectaSelectedItems.get(it.id) || 0;
            if (units > 0) {
                itemsToSend.push({
                    item_id: it.item_id,
                    inventory_id: it.inventory_id,
                    variation_id: it.variation_id,
                    variation_name: it.variation_name,
                    sku: it.sku,
                    title: it.title,
                    current_full_stock: it.current_stock,
                    vpd: it.vpd,
                    suggested_units: Math.round(it.vpd * 30),
                    units_to_send: units,
                    units_per_box: 0,
                    box_count: 0
                });
            }
        }
    });

    const payload = {
        destination_warehouse: 'meli_full',
        target_coverage_days: parseInt(document.getElementById('colectaDiasSelect')?.value, 10) || 30,
        lead_time_days: parseInt(document.getElementById('cfgLeadTime')?.value, 10) || 2,
        transit_days: (WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full).defaultTransit || 3,
        packaging_type: 'unidades',
        carrier_notes: document.getElementById('colectaCarrierNotes')?.value || '',
        pickup_date: document.getElementById('colectaFechaRetiroInput')?.value || null,
        items: itemsToSend
    };

    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            if (data.requires_upgrade) {
                const modalUp = document.getElementById('modalInboundUpgrade');
                if (modalUp) modalUp.style.display = 'flex';
                return;
            }
            alert(`Error creando envío: ${data.error || 'Verifique los datos.'}`);
            return;
        }

        const shipment = data.shipment;
        showToast(`Colecta ${shipment.shipment_code} creada con éxito: ${shipment.total_units} unidades hacia Villa Celina.`, 'success');

        // Abrir Hoja de Despacho en pestaña nueva para imprimir (autenticado)
        abrirRemitoOficial(shipment.id);

        // Actualizar tabla principal de stock para reflejar mercadería en tránsito
        cargarDatos();

        // Cerrar planificador y abrir Historial de Envíos
        cerrarModalColecta();
        abrirHistorialColectas();
    } catch (err) {
        showToast("Error de conexión al crear el envío: " + err.message, "error");
    }
}

function abrirRemitoOficial(shipmentId) {
    const token = getToken();
    const url = `${API_BASE}/full/inbound/shipments/${shipmentId}/remito-html?token=${encodeURIComponent(token || '')}`;
    window.open(url, '_blank');
}
const abrirHojaDespacho = abrirRemitoOficial;
window.abrirHojaDespacho = abrirRemitoOficial;
window.abrirRemitoOficial = abrirRemitoOficial;

// ── Cargar una colecta que ya está en Mercado Libre (arrastrando el PDF) ──────────
let importPdfArchivo = null;

function importPdfMostrar(paso) {
    ['importPdfPaso1', 'importPdfPaso2'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.style.display = (id === 'importPdfPaso' + paso) ? 'block' : 'none';
    });
    const bc = document.getElementById('btnConfirmarImportPdf');
    if (bc) bc.style.display = paso === 2 ? '' : 'none';
}

function abrirImportarColectaPdf() {
    const modal = document.getElementById('modalImportarPdf');
    if (!modal) return;
    importPdfArchivo = null;
    importPdfMostrar(1);
    const err = document.getElementById('importPdfError');
    if (err) err.textContent = '';
    modal.style.display = 'flex';
}

function cerrarImportarColectaPdf() {
    const modal = document.getElementById('modalImportarPdf');
    if (modal) modal.style.display = 'none';
    importPdfArchivo = null;
}

function htmlVistaPreviaPdf(envio) {
    const cuenta = { ok: 0, corto: 0, demas: 0 };
    const filas = (envio.productos || []).map(function (p) {
        const it = buscarItemPorSku(p.sku);
        const cmp = compararConPropuesta(p.unidades, it ? it.sugerido_al_ingreso : null);
        if (cuenta[cmp.estado] !== undefined) cuenta[cmp.estado]++;
        const clase = cmp.estado === 'ok' ? 'pc-info' : (cmp.estado === 'sinDato' ? '' : 'pc-cmp-aviso');
        return '<tr><td>' + escapeHtml(p.titulo) + '</td><td class="pc-sku-inline">' + escapeHtml(p.sku) +
            '</td><td style="text-align:right;font-weight:700;">' + escapeHtml(p.unidades) + ' u.</td>' +
            '<td class="' + clase + '" style="font-size:12px;">' + escapeHtml(cmp.texto) + '</td></tr>';
    }).join('');
    const resumenCmp = (cuenta.ok + cuenta.corto + cuenta.demas) > 0
        ? '<div class="pc-hero-sub" style="margin-top:6px;">Contra lo que sugiere EnvioBot: ' + cuenta.ok + ' coinciden, ' +
          cuenta.corto + ' quedan cortos, ' + cuenta.demas + ' van de más.</div>'
        : '';
    const faltan = (envio.sin_match || []).map(function (p) {
        return escapeHtml(p.titulo) + ' (' + escapeHtml(p.unidades) + ' u.)';
    });
    const nuevosCat = (envio.agregados_al_catalogo || []).map(function (p) {
        return escapeHtml(p.titulo) + (p.sku ? '' : ' (sin SKU: cargalo en Mercado Libre)') + (p.estado && p.estado !== 'active' ? ' [' + escapeHtml(p.estado) + ']' : '');
    });
    const avisoNuevos = nuevosCat.length
        ? '<div class="pc-vacio" style="margin-top:10px;">Se suma a tu catálogo ' + (nuevosCat.length === 1 ? 'un producto que todavía no figura' : nuevosCat.length + ' productos que todavía no figuran') +
          ' como Full en Mercado Libre: ' + nuevosCat.join(', ') + '. Cuando Mercado Libre lo marque como Full, EnvioBot lo sigue solo.</div>'
        : '';
    const aviso = avisoNuevos + (faltan.length
        ? '<div class="pc-vacio" style="margin-top:10px;">No encontré en EnvioBot ' + faltan.length +
          (faltan.length === 1 ? ' producto' : ' productos') + ', así que no se cargan: ' + faltan.join(', ') + '.</div>'
        : '');
    let existe = '';
    if (envio.ya_existe && envio.pdf_mas_viejo) {
        existe = '<div class="pc-vacio" style="margin-top:10px;">Este PDF es más viejo que el que ya cargaste (este se creó el ' + escapeHtml(envio.pdf_creado_el) +
            ' y el cargado es del ' + escapeHtml(envio.pdf_cargado_el) + '). No se aplica: vale el más nuevo. Bajá de nuevo el PDF de Mercado Libre si querés actualizarla.</div>';
    } else if (envio.ya_existe) {
        const c = envio.cambios || {};
        const li = [];
        (c.cambiados || []).forEach(function (x) { li.push('<li>' + escapeHtml(x.titulo) + ': ' + escapeHtml(x.antes) + ' → <b>' + escapeHtml(x.ahora) + ' u.</b></li>'); });
        (c.agregados || []).forEach(function (x) { li.push('<li>Se agrega ' + escapeHtml(x.titulo) + ': <b>' + escapeHtml(x.unidades) + ' u.</b></li>'); });
        (c.quitados || []).forEach(function (x) { li.push('<li>Se saca ' + escapeHtml(x.titulo) + ' (' + escapeHtml(x.unidades) + ' u.)</li>'); });
        existe = '<div class="pc-vacio" style="margin-top:10px;">Esta colecta ya está cargada en EnvioBot. ' + (li.length
            ? 'Mercado Libre la tiene distinta; al confirmar queda igual que el PDF (manda Mercado Libre):<ul style="text-align:left;margin:6px 0 0 18px;">' + li.join('') + '</ul>'
            : 'Tiene lo mismo que el PDF: no hay nada que cambiar.') + '</div>';
    }
    return '<div class="pc-hero-titulo">Envío #' + escapeHtml(envio.numero_ml) + '</div>' +
        '<div class="pc-hero-sub">' + (envio.productos || []).length + ' productos, ' + escapeHtml(envio.total_unidades) + ' unidades</div>' +
        resumenCmp +
        '<div style="max-height:240px;overflow:auto;margin-top:10px;"><table class="pc-table"><tbody>' + filas + '</tbody></table></div>' +
        aviso + existe;
}

async function enviarPdfColecta(archivo, fechaRetiro) {
    const fd = new FormData();
    fd.append('file', archivo);
    if (archivo && archivo.lastModified) fd.append('modificado', String(archivo.lastModified));   // para saber cuál PDF es el más nuevo
    if (fechaRetiro) fd.append('pickup_date', fechaRetiro);
    const res = await fetch(`${API_BASE}/full/inbound/import-pdf`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getToken()}` },
        body: fd
    });
    let data = {};
    try { data = await res.json(); } catch (e) { data = { error: 'El servidor no respondió bien.' }; }
    return { ok: res.ok, data: data };
}

async function procesarPdfColecta(archivo) {
    abrirImportarColectaPdf();
    const err = document.getElementById('importPdfError');
    if (!archivo || !/\.pdf$/i.test(archivo.name || '')) {
        if (err) err.textContent = 'Ese archivo no es un PDF. Arrastrá el PDF de instrucciones de preparación de Mercado Libre.';
        return;
    }
    try {
        const r = await enviarPdfColecta(archivo, null);
        if (!r.ok) {
            if (err) err.textContent = r.data.error || 'No pude leer el PDF.';
            return;
        }
        importPdfArchivo = archivo;
        document.getElementById('importPdfVista').innerHTML = htmlVistaPreviaPdf(r.data.envio);
        const btn = document.getElementById('btnConfirmarImportPdf');
        const env = r.data.envio;
        if (btn) {
            btn.disabled = !(env.productos || []).length || (!!env.ya_existe && (!!env.pdf_mas_viejo || !(env.cambios && env.cambios.hay_cambios)));
            btn.textContent = env.ya_existe ? 'Actualizar esta colecta' : 'Cargar esta colecta';
        }
        const campoFecha = document.getElementById('importPdfFecha');
        if (campoFecha && env.ya_existe && env.retiro_actual) campoFecha.value = env.retiro_actual;
        const e2 = document.getElementById('importPdfErrorPaso2');
        if (e2) e2.textContent = '';
        importPdfMostrar(2);
    } catch (e) {
        if (err) err.textContent = 'Error de conexión: ' + e.message;
    }
}

async function confirmarImportPdf() {
    const fecha = (document.getElementById('importPdfFecha') || {}).value;
    const err = document.getElementById('importPdfErrorPaso2');
    if (err) err.textContent = '';
    if (!fecha) {
        if (err) err.textContent = 'Poné la fecha de retiro (en Mercado Libre figura como "Turno reservado").';
        return;
    }
    try {
        const r = await enviarPdfColecta(importPdfArchivo, fecha);
        if (!r.ok) {
            if (err) err.textContent = r.data.error || 'No pude cargar la colecta.';
            return;
        }
        borrarBaseML(r.data.shipment.id);   // Mercado Libre y EnvioBot vuelven a ser lo mismo: ya no hay cambios pendientes
        showToast('Colecta ' + r.data.shipment.shipment_code + (r.data.actualizada ? ' actualizada con lo de Mercado Libre: ' : ' cargada: ') + r.data.shipment.total_units + ' unidades.', 'success');
        cerrarImportarColectaPdf();
        cargarDatos();
    } catch (e) {
        if (err) err.textContent = 'Error de conexión: ' + e.message;
    }
}

// Arrastrar un PDF a cualquier parte de la pantalla abre la carga.
['dragover', 'drop'].forEach(function (nombre) {
    window.addEventListener(nombre, function (ev) {
        const tipos = ev.dataTransfer && ev.dataTransfer.types;
        if (!tipos || Array.prototype.indexOf.call(tipos, 'Files') < 0) return;
        ev.preventDefault();
        if (nombre === 'drop') {
            const f = ev.dataTransfer.files && ev.dataTransfer.files[0];
            if (f) procesarPdfColecta(f);
        }
    });
});

window.abrirImportarColectaPdf = abrirImportarColectaPdf;
window.cerrarImportarColectaPdf = cerrarImportarColectaPdf;
window.procesarPdfColecta = procesarPdfColecta;
window.confirmarImportPdf = confirmarImportPdf;

// ── Modales Independientes: Armar Colecta vs Historial de Envíos ──

function abrirHistorialColectas() {
    cerrarModalColecta();
    const modalEdit = document.getElementById('modalEditarEnvio');
    if (modalEdit) modalEdit.style.display = 'none';
    const modal = document.getElementById('modalHistorialEnvios');
    if (modal) modal.style.display = 'flex';
    cargarHistorialColectas();
}
window.abrirHistorialColectas = abrirHistorialColectas;

function cerrarModalHistorialEnvios() {
    const modal = document.getElementById('modalHistorialEnvios');
    if (modal) modal.style.display = 'none';
}
window.cerrarModalHistorialEnvios = cerrarModalHistorialEnvios;

// ── Ventana de Avisos: cambios notorios en el ritmo de venta ─────────────────────
let _avisosVistosHasta = 0;
try { _avisosVistosHasta = Number(localStorage.getItem('avisosVistosHasta')) || 0; } catch (e) { /* sin almacenamiento */ }

function abrirAvisos() {
    const modal = document.getElementById('modalAvisos');
    if (modal) modal.style.display = 'flex';
    cargarAvisos(false);
}
window.abrirAvisos = abrirAvisos;

function cerrarAvisos() {
    const modal = document.getElementById('modalAvisos');
    if (modal) modal.style.display = 'none';
}
window.cerrarAvisos = cerrarAvisos;

async function cargarAvisos(soloContador = false) {
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/avisos`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await res.json();
        if (!data.ok) return;
        const avisos = data.avisos || [];
        const delPanel = avisosDelPanel();
        const vistosPanel = avisosEmergentesVistos();
        const nuevos = avisos.filter(a => a.fecha && Date.parse(a.fecha) > _avisosVistosHasta).length +
            delPanel.filter(a => vistosPanel.indexOf(a.id) === -1).length;
        const badge = document.getElementById('topbarAvisosBadge');
        const boton = document.getElementById('btnAvisosTop');
        if (badge) { badge.textContent = nuevos; badge.style.display = nuevos ? 'inline-block' : 'none'; }
        if (boton) boton.classList.toggle('sin-leer', nuevos > 0);
        if (soloContador) return;

        const cont = document.getElementById('avisosContainer');
        if (!cont) return;
const paraCorregir = delPanel.length ? `<div style="font-size: 13px; font-weight: 700; margin: 0 0 8px 0;">Para corregir ahora</div>` + delPanel.map(a => `<div class="aviso-cartel" style="border: 1px solid var(--border); border-left: 4px solid ${a.tipo === 'exceso' ? 'var(--danger)' : 'var(--accent)'}; border-radius: 8px; margin-bottom: 10px; padding: 10px 12px; background: var(--surf2);">
            <strong>${escapeHtml(a.titulo)}</strong> <span style="font-size: 11px; color: var(--text2);">leído</span>
            <div style="font-size: 13px; margin-top: 4px;">${escapeHtml(a.detalle)}</div>
            ${a.accion ? `<div style="margin-top: 8px;"><button type="button" class="btn btn-sm${a.tipo === 'exceso' ? ' btn-sacar' : ''}" onclick="cerrarAvisos(); ${a.tipo === 'exceso' ? 'sacarDeColecta(' + Number(a.itemId) + ')' : 'abrirModalColecta()'}">${escapeHtml(a.accion)}</button></div>` : ''}
        </div>`).join('') : '';
        cont.innerHTML = paraCorregir + (avisos.length ? avisos.map(a => {
            const baja = a.sentido === 'baja';
            const color = a.revertido ? 'var(--text2)' : (baja ? 'var(--red, #e5484d)' : 'var(--green, #30a46c)');
            const titulo = a.revertido ? 'Se revirtió: ya no es un problema'
                : (baja ? 'Bajó la venta: te puede sobrar stock' : 'Se aceleró la venta: puede faltar stock');
            const fecha = a.fecha ? new Date(a.fecha) : null;
            const cuando = fecha ? fecha.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            const nuevo = a.fecha && Date.parse(a.fecha) > _avisosVistosHasta;
            return `<details class="aviso-cartel" style="border: 1px solid var(--border); border-left: 4px solid ${color}; border-radius: 8px; margin-bottom: 10px; background: var(--surf2);">
                <summary>
                    <span style="min-width: 0;">
                        <strong style="color: ${color};">${nuevo ? '● ' : ''}${escapeHtml(titulo)}</strong>
                        <span style="display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(a.producto)}</span>
                    </span>
                    <span style="font-size: 12px; color: var(--text2); white-space: nowrap;">${escapeHtml(cuando)}</span>
                </summary>
                <div class="aviso-cuerpo">
                    <div style="font-size: 12px; color: var(--text2);">${escapeHtml(cuando)} · Publicación ${escapeHtml(a.item_id)}${a.sku ? ' · SKU ' + escapeHtml(a.sku) : ''}${a.stock != null ? ' · Stock en Full: ' + escapeHtml(String(a.stock)) : ''}</div>
                    <div style="margin-top: 6px;">${escapeHtml(a.detalle)}</div>
                    ${a.revertido ? '' : '<div style="font-size: 12px; color: var(--text2); margin-top: 6px;">Te recomendamos verificar qué sucede y si tenés stock suficiente para la próxima colecta.</div>'}
                </div>
            </details>`;
        }).join('') : (delPanel.length ? '' : `<div style="text-align: center; padding: 40px; color: var(--text2);">No hay avisos. Cuando la venta de un producto baje de forma sostenida y te pueda sobrar stock, vas a verlo acá.</div>`));

        // Registro de WhatsApp: qué se habría mandado (modo prueba) y cuándo se frenaría, para decidir si es una molestia.
        const registro = data.registro || [];
        const reglas = data.reglas || [];
        const cuandoDe = r => r.fecha ? new Date(r.fecha).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        cont.innerHTML += `<details class="aviso-cartel" style="border: 1px solid var(--border); border-radius: 8px; margin-top: 16px; background: var(--surf2);">
            <summary><strong>Registro de WhatsApp${data.modo_prueba ? ' (modo prueba: no se manda nada)' : ''}</strong>
                <span style="font-size: 12px; color: var(--text2);">${registro.length} en los últimos 30 días</span></summary>
            <div class="aviso-cuerpo">
                <div style="font-size: 13px; font-weight: 600; margin-bottom: 4px;">Cuándo se manda y cuándo se frena</div>
                <ul style="margin: 0 0 10px 18px; padding: 0; font-size: 13px;">${reglas.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
                <div style="font-size: 13px; font-weight: 600; margin-bottom: 4px;">${data.modo_prueba ? 'Lo que se habría mandado' : 'Lo que se mandó'}</div>
                ${registro.length ? registro.map(r => `<div style="font-size: 13px; padding: 6px 0; border-top: 1px solid var(--border);">
                    <span style="color: var(--text2);">${escapeHtml(cuandoDe(r))}</span>
                    ${r.producto ? ' · <strong>' + escapeHtml(r.producto) + '</strong>' : ''}<br>${escapeHtml(r.detalle)}</div>`).join('')
                    : '<div style="font-size: 13px; color: var(--text2);">Todavía no hubo nada que mandar.</div>'}
            </div>
        </details>`;

        _avisosVistosHasta = Date.now();
        marcarAvisosEmergentesVistos(delPanel.map(a => a.id));
        try { localStorage.setItem('avisosVistosHasta', String(_avisosVistosHasta)); } catch (e) { /* sin almacenamiento */ }
        if (badge) badge.style.display = 'none';
        if (boton) boton.classList.remove('sin-leer');
    } catch (e) {
        const cont = document.getElementById('avisosContainer');
        if (cont && !soloContador) cont.textContent = 'No se pudieron cargar los avisos.';
    }
}
window.cargarAvisos = cargarAvisos;

// Baja a un archivo de la PC las colectas recibidas de hace más de un mes y, con OK del usuario, las borra de la base.
async function archivarRecibidasViejas(todas) {
    const q = todas === true ? '?todas=1' : '';
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/inbound/recibidas-viejas${q}`, { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await res.json();
        if (!data.ok) { alert(data.error || 'No se pudo consultar.'); return; }
        const viejas = data.colectas || [];
        if (!viejas.length) { showToast(todas === true ? 'No hay colectas entregadas.' : 'No hay colectas recibidas de más de un mes.', 'info'); return; }
        const csv = csvColectasViejas(viejas);
        if (!confirm('Hay ' + viejas.length + (todas === true ? ' colectas entregadas.' : ' colectas recibidas de hace más de un mes.') + '\n\nSe va a bajar un archivo a tu PC con todo su detalle y después se borran de EnvioBot.\n¿Seguimos?')) return;
        const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = todas === true ? 'colectas_entregadas_' + claveDiaLocal(new Date()) + '.csv' : 'colectas_recibidas_hasta_' + (data.corte || 'hoy') + '.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        if (!confirm('¿Se bajó bien el archivo "' + a.download + '"?\n\nSi lo tenés, apretá Aceptar y borro esas colectas de EnvioBot. Si no, Cancelar: no se borra nada.')) return;
        const del = await fetch(`${API_BASE}/full/inbound/recibidas-viejas${q}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        const r = await del.json();
        showToast(r.ok ? 'Se borraron ' + r.borradas + ' colectas viejas de EnvioBot.' : (r.error || 'No se pudo borrar.'), r.ok ? 'success' : 'error');
    } catch (e) {
        alert('No se pudo completar: ' + e.message);
    }
}
window.archivarRecibidasViejas = archivarRecibidasViejas;

function csvColectasViejas(colectas) {
    const celda = v => '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
    const filas = [['Colecta', 'Retiro', 'Ingreso a Full', 'Estado', 'SKU', 'Producto', 'Unidades']];
    colectas.forEach(function (c) {
        const prods = (c.productos && c.productos.length) ? c.productos : [{ sku: '', titulo: '', unidades: '' }];
        prods.forEach(p => filas.push([c.codigo, c.fecha_retiro, c.fecha_ingreso, c.estado, p.sku, p.titulo, p.unidades]));
    });
    return filas.map(f => f.map(celda).join(';')).join('\r\n');
}

function irACrearColectaDesdeHistorial() {
    cerrarModalHistorialEnvios();
    abrirModalColecta();
}
window.irACrearColectaDesdeHistorial = irACrearColectaDesdeHistorial;

function irAHistorialDesdeColecta() {
    cerrarModalColecta();
    abrirHistorialColectas();
}
window.irAHistorialDesdeColecta = irAHistorialDesdeColecta;

async function cargarHistorialColectas(soloBadge = false) {
    const token = getToken();
    const container = document.getElementById('historialEnviosContainer') || document.getElementById('colectaHistorialContainer');
    const badge = document.getElementById('colectaHistorialBadge');
    const topBadge = document.getElementById('topbarHistorialBadge');
    const totalBadge = document.getElementById('historialTotalBadge');
    if (!token) return;

    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok && Array.isArray(data.shipments)) {
            inboundShipmentsList = data.shipments;
            const entregada = sh => sh.status === 'delivered' || sh.meli_inbound_status === 'received';
            const vigentes = inboundShipmentsList.filter(sh => !entregada(sh) && sh.status !== 'cancelled');
            const entregadas = inboundShipmentsList.filter(entregada);
            const canceladas = inboundShipmentsList.filter(sh => sh.status === 'cancelled' && !entregada(sh));
            const lista = historialFiltro === 'entregadas' ? entregadas : (historialFiltro === 'canceladas' ? canceladas : (historialFiltro === 'todas' ? inboundShipmentsList : vigentes));
            const count = vigentes.length;
            const filtros = document.getElementById('historialFiltros');
            if (filtros) {
                filtros.innerHTML = [['vigentes', 'Vigentes', vigentes.length], ['entregadas', 'Entregadas', entregadas.length], ['canceladas', 'Canceladas', canceladas.length], ['todas', 'Todas', inboundShipmentsList.length]]
                    .filter(f => f[2] > 0 || f[0] === historialFiltro || f[0] === 'vigentes')
                    .map(f => `<button type="button" class="chip-filtro${historialFiltro === f[0] ? ' chip-filtro-activo' : ''}" onclick="cambiarFiltroHistorial('${f[0]}')">${f[1]} <b>${f[2]}</b></button>`).join('') +
                    (historialFiltro === 'entregadas' && entregadas.length ? `<button type="button" class="btn btn-secondary btn-sm" style="margin-left:auto;" onclick="archivarRecibidasViejas(true)" title="Baja las colectas entregadas a un archivo CSV de tu PC y, si confirmás, las borra de EnvioBot">Guardar en mi PC y borrar las entregadas</button>` : '');
            }
            if (badge) badge.textContent = count;
            if (topBadge) topBadge.textContent = count || '';
            if (totalBadge) totalBadge.textContent = `${lista.length} ${lista.length === 1 ? 'envío' : 'envíos'}`;

            if (soloBadge) return;

            if (!container) return;
            if (lista.length === 0 && inboundShipmentsList.length > 0) {
                container.innerHTML = `<div style="text-align: center; padding: 40px 20px; color: var(--text2);">No hay envíos en esta vista.${historialFiltro === 'vigentes' && entregadas.length ? ` Tenés ${entregadas.length} entregadas (tocá "Entregadas" para verlas).` : ''}</div>`;
                return;
            }
            if (count === 0 && inboundShipmentsList.length === 0) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 48px 20px; color: var(--text2);">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity: 0.45; margin-bottom: 10px;">
                            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
                            <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                            <line x1="12" y1="22.08" x2="12" y2="12"></line>
                        </svg><br>
                        <strong style="font-size: 15px; color: var(--text);">No hay envíos registrados todavía.</strong><br>
                        <span style="font-size: 13px; margin-top: 4px; display: inline-block;">Armá tu primera colecta desde <strong>Armar esta colecta</strong>, en la colecta automática del Resumen.</span>
                    </div>
                `;
                return;
            }

            container.innerHTML = lista.map(sh => {
                const statusMap = {
                    'scheduled': { text: 'En Preparación', color: '#64b5f6', bg: 'rgba(33, 150, 243, 0.15)' },
                    'in_transit': { text: 'En Tránsito', color: '#ffb74d', bg: 'rgba(255, 152, 0, 0.15)' },
                    'delivered': { text: 'Ingresado en Full', color: '#81c784', bg: 'rgba(76, 175, 80, 0.15)' },
                    'cancelled': { text: 'Cancelado', color: '#9e9e9e', bg: 'rgba(158, 158, 158, 0.15)' }
                };
                const st = statusMap[sh.status] || { text: sh.status, color: '#fff', bg: '#333' };
                const esEditable = (sh.status === 'scheduled' || sh.status === 'draft');

                const btnEditarHtml = esEditable
                    ? `<button type="button" class="btn btn-secondary btn-sm" onclick="abrirModalEditarEnvio(${sh.id})" title="Editar cantidades, artículos o fecha de este envío">Editar Envío</button>`
                    : `<button type="button" class="btn btn-secondary btn-sm" disabled style="opacity: 0.45; cursor: not-allowed;" title="Envío no editable: ya fue despachado o cancelado">Despachado (No editable)</button>`;

                return `
                    <div style="background: var(--surf2); border: 1px solid var(--border); border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; transition: border-color 0.15s ease;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
                            <div>
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <strong style="font-size: 15px; color: var(--text);">${sh.shipment_code}</strong>
                                    <span style="background: ${st.bg}; color: ${st.color}; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">
                                        ${st.text}
                                    </span>
                                </div>
                                <div style="font-size: 12px; color: var(--text2); margin-top: 3px;">
                                    Fecha retiro: <strong>${sh.pickup_date || 'A coordinar'}</strong> · Destino: ${sh.destination_name}
                                </div>
                            </div>
                            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
                                <button type="button" class="btn btn-sm" style="background: var(--accent); color: #111; font-weight: 700;" onclick="abrirRemitoOficial(${sh.id})">
                                    Ver Hoja de Despacho
                                </button>
                                ${botonesMlColecta(sh.id, sh.shipment_code)}
                                ${btnEditarHtml}
                                <button type="button" class="btn btn-secondary btn-sm" id="btnToggleDetalle_${sh.id}" onclick="toggleDetalleArticulosHistorial(${sh.id})" title="Ver lista de artículos de este envío">
                                    Ver Artículos (${sh.total_items})
                                </button>
                                <select onchange="cambiarEstadoEnvioInbound(${sh.id}, this.value)" class="filter-select" style="padding: 4px 8px; font-size: 11px;">
                                    <option value="scheduled" ${sh.status === 'scheduled' ? 'selected' : ''}>En Preparación</option>
                                    <option value="in_transit" ${sh.status === 'in_transit' ? 'selected' : ''}>En Tránsito</option>
                                    <option value="delivered" ${sh.status === 'delivered' ? 'selected' : ''}>Ingresado en Full</option>
                                    <option value="cancelled" ${sh.status === 'cancelled' ? 'selected' : ''}>Cancelar</option>
                                </select>
                                <button type="button" class="btn btn-secondary btn-sm" title="Eliminar envío" onclick="eliminarEnvioInbound(${sh.id})">✕</button>
                            </div>
                        </div>

                        <div style="display: flex; gap: 16px; font-size: 12px; color: var(--text); padding-top: 8px; border-top: 1px dashed var(--border); flex-wrap: wrap;">
                            <div>Total SKUs: <strong>${sh.total_items}</strong></div>
                            <div>Unidades totales: <strong style="color: var(--accent);">${sh.total_units} un.</strong></div>
                            ${sh.carrier_notes ? `<div>Obs: <em>${sh.carrier_notes}</em></div>` : ''}
                        </div>

                        <!-- Detalle desplegable de artículos del envío -->
                        <div id="detalleArticulos_${sh.id}" style="display: none; margin-top: 10px; border-top: 1px solid var(--border); padding-top: 10px;">
                            <div style="text-align: center; color: var(--text2); font-size: 12px; padding: 8px;">Cargando detalle de artículos...</div>
                        </div>
                    </div>
                `;
            }).join('');
        }
    } catch (e) {
        if (container) container.innerHTML = `<div style="text-align: center; color: #ef4444; padding: 20px;">Error cargando historial: ${e.message}</div>`;
    }
}
window.cargarHistorialColectas = cargarHistorialColectas;

function cambiarFiltroHistorial(f) {
    historialFiltro = f;
    cargarHistorialColectas();
}
window.cambiarFiltroHistorial = cambiarFiltroHistorial;

async function avisarHorarioColecta(shipmentId, codigo) {
    const token = getToken();
    if (!token) return;
    const etiqueta = codigo ? ` (${codigo})` : '';
    const texto = window.prompt(
        `Pegá acá los "Datos de la colecta" copiados de Mercado Libre${etiqueta} (o escribí el horario, ej: "entre las 16:00 y las 18:00 hs"):\n\n` +
        `EnvioBot lo analiza con IA y se lo manda por WhatsApp a los destinatarios configurados en tu agenda.`,
        ''
    );
    if (!texto || !texto.trim()) return;
    try {
        const res = await fetch(`${API_BASE}/full/inbound/colecta-aviso`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ shipment_id: shipmentId || null, texto: texto.trim() })
        });
        const data = await res.json();
        if (res.ok && data.ok) {
            showToast(data.message || 'Horario de colecta enviado por WhatsApp.', 'success');
            cargarHistorialColectas();
        } else {
            showToast(data.error || 'No se pudo enviar el aviso por WhatsApp.', 'error');
        }
    } catch (e) {
        showToast('Error de conexión: ' + e.message, 'error');
    }
}
window.avisarHorarioColecta = avisarHorarioColecta;
window.urlEnvioMl = urlEnvioMl;

async function toggleDetalleArticulosHistorial(shipmentId) {
    const el = document.getElementById(`detalleArticulos_${shipmentId}`);
    const btn = document.getElementById(`btnToggleDetalle_${shipmentId}`);
    if (!el) return;

    if (el.style.display === 'block') {
        el.style.display = 'none';
        if (btn) btn.textContent = btn.textContent.replace('Ocultar', 'Ver');
        return;
    }

    el.style.display = 'block';
    if (btn) btn.textContent = btn.textContent.replace('Ver', 'Ocultar');

    const token = getToken();
    if (!token) return;

    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${shipmentId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok && Array.isArray(data.items)) {
            if (data.items.length === 0) {
                el.innerHTML = `<div style="color: var(--text2); font-size: 12px; padding: 6px;">No hay artículos registrados en este envío.</div>`;
                return;
            }
            el.innerHTML = `
                <table style="width: 100%; font-size: 11.5px; border-collapse: collapse;">
                    <thead>
                        <tr style="color: var(--text2); text-align: left; border-bottom: 1px solid var(--border);">
                            <th style="padding: 4px 8px;">Artículo</th>
                            <th style="padding: 4px 8px;">SKU</th>
                            <th style="padding: 4px 8px; text-align: center;">Stock Full</th>
                            <th style="padding: 4px 8px; text-align: center;">VPD</th>
                            <th style="padding: 4px 8px; text-align: center;">Unidades</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.items.map(it => `
                            <tr style="border-bottom: 1px dashed rgba(255,255,255,0.05);">
                                <td style="padding: 6px 8px; color: var(--text);">${it.title}</td>
                                <td style="padding: 6px 8px; font-family: monospace; color: var(--accent);">${it.sku || '-'}</td>
                                <td style="padding: 6px 8px; text-align: center;">${it.current_full_stock}</td>
                                <td style="padding: 6px 8px; text-align: center;">${it.vpd}</td>
                                <td style="padding: 6px 8px; text-align: center; font-weight: 700; color: var(--accent);">${it.units_to_send}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        } else {
            el.innerHTML = `<div style="color: #ef4444; font-size: 12px; padding: 6px;">Error cargando detalle: ${data.error || 'Respuesta inválida'}</div>`;
        }
    } catch (e) {
        el.innerHTML = `<div style="color: #ef4444; font-size: 12px; padding: 6px;">Error de conexión: ${e.message}</div>`;
    }
}
window.toggleDetalleArticulosHistorial = toggleDetalleArticulosHistorial;

async function cambiarEstadoEnvioInbound(shipmentId, status) {
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${shipmentId}/status`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status })
        });
        const data = await res.json();
        if (data.ok) {
            cargarHistorialColectas();
            // Actualizar stock principal para recalcular stock en tránsito
            if (typeof cargarDatos === 'function') cargarDatos();
        } else {
            alert(data.error || "No se pudo actualizar el estado.");
        }
    } catch (err) {
        alert("Error de conexión: " + err.message);
    }
}
window.cambiarEstadoEnvioInbound = cambiarEstadoEnvioInbound;

async function eliminarEnvioInbound(shipmentId) {
    if (!(await confirmarConDeshacer("Se elimina el registro de la colecta."))) return;
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${shipmentId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok) {
            cargarHistorialColectas();
            if (typeof cargarDatos === 'function') cargarDatos();
        } else {
            alert(data.error || "No se pudo eliminar el envío.");
        }
    } catch (err) {
        alert("Error de conexión: " + err.message);
    }
}
window.eliminarEnvioInbound = eliminarEnvioInbound;

// ── Lógica del Editor de Envíos Inbound (Edición Total) ──

let shipmentEnEdicionId = null;
let itemsEnEdicion = [];
let edicionCerrada = false;        // pasó el límite de edición de una colecta de ML: se muestra solo para ver
let limiteEdicionCerrada = null;

// Muestra u oculta los controles de edición según la colecta siga abierta o ya haya cerrado.
function aplicarModoCerradoEdicion() {
    const mostrar = (id, visible) => { const el = document.getElementById(id); if (el) el.style.display = visible ? '' : 'none'; };
    mostrar('editarEnvioBuscador', !edicionCerrada);
    mostrar('btnGuardarEdicionEnvio', !edicionCerrada);
    const cancelar = document.getElementById('btnCancelarEdicionEnvio');
    if (cancelar) cancelar.textContent = edicionCerrada ? 'Cerrar' : 'Cancelar';
    const sub = document.getElementById('editarEnvioSubtitulo');
    if (sub) {
        sub.textContent = edicionCerrada
            ? 'Esta colecta ya no se puede modificar. Podés ver lo que se mandó.'
            : 'Modificá fecha de retiro, agregá o quitá artículos, y ajustá las cantidades antes de enviar a Villa Celina.';
    }
    ['editarEnvioFechaRetiro', 'editarEnvioPackaging', 'editarEnvioNotas'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = edicionCerrada;
    });
    const aviso = document.getElementById('editarEnvioCerradaAviso');
    if (!aviso) return;
    if (!edicionCerrada) { aviso.style.display = 'none'; return; }
    const cuando = limiteEdicionCerrada ? ` (el límite fue el ${textoLimiteEdicion(limiteEdicionCerrada)})` : '';
    const texto = document.getElementById('editarEnvioCerradaTexto');
    if (texto) {
        texto.textContent = `Mercado Libre la cerró${cuando}, así que no se pueden sumar artículos ni cambiar cantidades. `
            + 'Lo que falta reponer va en una colecta nueva, que se crea en Mercado Libre.';
    }
    aviso.style.display = 'block';
}

function prepararProximaColectaDesdeCerrada() {
    cerrarModalEditarEnvio(false);
    abrirModalColecta();
}
window.prepararProximaColectaDesdeCerrada = prepararProximaColectaDesdeCerrada;

async function abrirModalEditarEnvio(shipmentId) {
    const token = getToken();
    if (!token) return;

    cerrarModalColecta();
    cerrarModalHistorialEnvios();

    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${shipmentId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (!data.ok || !data.shipment) {
            alert(data.error || "No se pudo cargar el envío para editar.");
            abrirHistorialColectas();
            return;
        }

        const sh = data.shipment;
        if (['in_transit', 'delivered', 'cancelled'].includes(sh.status)) {
            alert(`No se puede modificar un envío en estado '${sh.status}'. Solo se pueden editar envíos en preparación o borradores.`);
            abrirHistorialColectas();
            return;
        }

        shipmentEnEdicionId = shipmentId;
        salirDelPasoMercadoLibre();
        itemsEnEdicion = (data.items || []).map(it => ({
            id: it.id,
            item_id: String(it.item_id || ''),
            inventory_id: it.inventory_id || null,
            variation_id: it.variation_id || null,
            variation_name: it.variation_name || null,
            sku: it.sku || '',
            title: it.title || 'Producto sin título',
            current_full_stock: parseInt(it.current_full_stock, 10) || 0,
            vpd: parseFloat(it.vpd) || 0,
            suggested_units: parseInt(it.suggested_units, 10) || 0,
            units_to_send: parseInt(it.units_to_send, 10) || 1,
            units_per_box: parseInt(it.units_per_box, 10) || 0,
            box_count: parseInt(it.box_count, 10) || 1
        }));

        itemsOriginalesEdicion = itemsEnEdicion.map(it => Object.assign({}, it));   // para saber qué hay que cambiar en Mercado Libre
        codigoEnvioEnEdicion = String(sh.shipment_code || '');
        citaEnEdicion = sh.cita || null;
        citaCorregida = undefined;
        // Si ya se guardaron cambios acá que todavía no están en Mercado Libre, la base para comparar es lo que Mercado Libre tiene (el último PDF).
        // La base viene del servidor (todas las computadoras ven la misma); este navegador queda de respaldo si el servidor todavía no la guarda.
        const baseServidor = Array.isArray(sh.ml_base) ? sh.ml_base.map(it => Object.assign({}, it, { units_to_send: parseInt(it.units_to_send, 10) || 0 })) : null;
        const baseML = baseServidor || leerBaseML(shipmentId);
        if (baseML) itemsOriginalesEdicion = baseML;

        // Llenar cabecera del modal
        const headerCode = document.getElementById('editarEnvioCodigoHeader');
        if (headerCode) headerCode.textContent = sh.shipment_code;

        edicionCerrada = !!sh.cerrada_por_ml;
        limiteEdicionCerrada = sh.limite_edicion || null;

        const badge = document.getElementById('editarEnvioStatusBadge');
        if (badge) {
            if (edicionCerrada) {
                badge.textContent = 'Cerrada por Mercado Libre';
                badge.style.background = 'rgba(239, 68, 68, 0.15)';
                badge.style.color = '#ef4444';
            } else {
                badge.textContent = 'En Preparación / Editable';
                badge.style.background = 'rgba(33, 150, 243, 0.15)';
                badge.style.color = '#64b5f6';
            }
        }
        aplicarModoCerradoEdicion();

        // Llenar campos de formulario
        const fechaInput = document.getElementById('editarEnvioFechaRetiro');
        if (fechaInput) {
            fechaInput.value = sh.pickup_date ? String(sh.pickup_date).split('T')[0] : '';
        }

        const notasInput = document.getElementById('editarEnvioNotas');
        if (notasInput) {
            notasInput.value = sh.carrier_notes || '';
        }

        // Limpiar buscador de artículos
        const searchInput = document.getElementById('editarEnvioBuscarInput');
        if (searchInput) searchInput.value = '';
        const resultadosContainer = document.getElementById('editarEnvioResultadosBusqueda');
        if (resultadosContainer) {
            resultadosContainer.innerHTML = '';
            resultadosContainer.style.display = 'none';
        }

        renderizarItemsEdicion();
        verificarAlertasStockEdicion();

        const modal = document.getElementById('modalEditarEnvio');
        if (modal) modal.style.display = 'flex';
    } catch (e) {
        alert("Error de conexión al cargar envío: " + e.message);
        abrirHistorialColectas();
    }
}
window.abrirModalEditarEnvio = abrirModalEditarEnvio;

function cerrarModalEditarEnvio(volverAlHistorial = true) {
    const modal = document.getElementById('modalEditarEnvio');
    if (modal) modal.style.display = 'none';
    shipmentEnEdicionId = null;
    itemsEnEdicion = [];
    salirDelPasoMercadoLibre();
    if (volverAlHistorial) {
        abrirHistorialColectas();
    }
}
window.cerrarModalEditarEnvio = cerrarModalEditarEnvio;

function verificarAlertasStockEdicion() {
    const alertBox = document.getElementById('editarEnvioAlertasStock');
    const listContainer = document.getElementById('editarEnvioListaSugeridosCriticos');
    if (!alertBox || !listContainer) return;

    if (!Array.isArray(itemsData) || itemsData.length === 0) {
        alertBox.style.display = 'none';
        return;
    }

    const idsEnEdicion = new Set(itemsEnEdicion.map(it => String(it.item_id || '')));
    const skusEnEdicion = new Set(itemsEnEdicion.map(it => (it.sku || '').toLowerCase()).filter(Boolean));

    // Buscar productos críticos o con quiebre que NO están en la colecta actual
    const criticosFuera = itemsData.filter(it => {
        const itemIdStr = String(it.item_id || it.id);
        const itemSku = (it.sku || '').toLowerCase();
        if (idsEnEdicion.has(itemIdStr)) return false;
        if (itemSku && skusEnEdicion.has(itemSku)) return false;

        const isRisk = !it.pausado && (it.status === 'critical' || it.status === 'warning' || it.status === 'out_of_stock' || (it.days_left !== null && it.days_left <= 10) || it.current_stock <= 0);
        return isRisk;
    });

    // Colecta cerrada: lo que está en riesgo se lista como material para la próxima, sin botón de sumar.
    if (edicionCerrada) {
        alertBox.style.display = 'none';
        listContainer.innerHTML = '';
        const proxima = document.getElementById('editarEnvioListaProxima');
        if (!proxima) return;
        proxima.innerHTML = criticosFuera.length === 0 ? '' :
            '<div style="font-size: 11px; font-weight: 700; color: var(--text2); text-transform: uppercase;">Para la próxima colecta</div>'
            + criticosFuera.slice(0, 8).map(it => {
                const vpd = parseFloat(it.vpd) || 0;
                const stock = parseInt(it.current_stock, 10) || 0;
                const sug = unidadesASumarEnEdicion(it);
                const skuStr = it.sku ? `SKU: ${it.sku}` : 'Sin SKU';
                return `<div style="background: var(--surf2); border: 1px solid var(--border); border-radius: 6px; padding: 6px 10px;">
                    <div style="font-weight: 700; color: var(--text); font-size: 12px;">${it.title}</div>
                    <div style="font-size: 11px; color: var(--text2); display: flex; gap: 8px; margin-top: 1px;">
                        <span style="color: var(--accent); font-family: monospace;">${skuStr}</span>
                        <span>Stock Full: <strong style="color: ${stock <= 0 ? '#ef4444' : 'var(--text)'};">${stock}</strong></span>
                        <span>Ritmo: <strong>${vpd}/día</strong></span>
                        <span style="color: #64b5f6;">Sugerido: <strong>${sug} un.</strong></span>
                    </div></div>`;
            }).join('');
        return;
    }

    if (criticosFuera.length === 0) {
        alertBox.style.display = 'none';
        listContainer.innerHTML = '';
        return;
    }

    alertBox.style.display = 'block';
    listContainer.innerHTML = criticosFuera.slice(0, 8).map(it => {
        const vpd = parseFloat(it.vpd) || 0;
        const stock = parseInt(it.current_stock, 10) || 0;
        const sug = unidadesASumarEnEdicion(it);
        const skuStr = it.sku ? `SKU: ${it.sku}` : 'Sin SKU';

        return `
            <div style="display: flex; justify-content: space-between; align-items: center; background: var(--surf2); border: 1px solid var(--border); border-radius: 6px; padding: 6px 10px; gap: 8px;">
                <div style="flex: 1; min-width: 0;">
                    <div style="font-weight: 700; color: var(--text); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${it.title}</div>
                    <div style="font-size: 11px; color: var(--text2); display: flex; gap: 8px; margin-top: 1px;">
                        <span style="color: var(--accent); font-family: monospace;">${skuStr}</span>
                        <span>Stock Full: <strong style="color: ${stock <= 0 ? '#ef4444' : 'var(--text)'};">${stock}</strong></span>
                        <span>Ritmo: <strong>${vpd}/día</strong></span>
                        <span style="color: #64b5f6;">Sugerido: <strong>${sug} un.</strong></span>
                    </div>
                </div>
                <button type="button" class="btn btn-sm" style="background: var(--accent); color: #111; font-weight: 700; font-size: 11px; padding: 4px 9px; white-space: nowrap;" 
                        onclick="agregarItemCriticoAEdicion(${it.id}, ${sug})">
                    + Sumar a esta colecta
                </button>
            </div>
        `;
    }).join('');
}
window.verificarAlertasStockEdicion = verificarAlertasStockEdicion;

// Unidades a sumar a una colecta: las mismas que muestra el panel ("Agregar N u. a la colecta"). Si el panel no
// tiene sugerencia para ese producto, la cuenta de siempre (25 días de ritmo menos el stock).
function unidadesASumarEnEdicion(it) {
    const plan = unidadesPlanHoy(it);
    if (plan !== null && plan > 0) return plan;
    if ((it.sugerido_al_ingreso || 0) > 0) return Math.round(it.sugerido_al_ingreso);
    const vpd = parseFloat(it.vpd) || 0;
    const stock = parseInt(it.current_stock, 10) || 0;
    return Math.max(1, Math.ceil((25 * vpd) - stock), Math.round(vpd * 25) || 5);
}

// Botón "Agregar" de una fila del panel: abre la colecta que sigue abierta con el producto ya sumado.
// No guarda nada solo: queda para revisar y apretar Guardar.
async function sumarAColectaAbierta(itemId) {
    const col = colectaAbiertaVigente();
    const it = itemsData.find(x => x.id === itemId);
    if (!col || !it) return;
    await abrirModalEditarEnvio(col.id);
    if (edicionCerrada) { showToast('Esa colecta ya cerró: no se puede cambiar.', 'error'); return; }
    if (itemsEnEdicion.some(x => String(x.item_id) === String(it.item_id || it.id))) {
        showToast('Ese producto ya está en la colecta: ajustá las unidades.', 'info');
        return;
    }
    agregarItemCriticoAEdicion(it.id, unidadesASumarEnEdicion(it));
    showToast('Revisá las unidades y apretá Guardar para confirmar.', 'info');
}
window.sumarAColectaAbierta = sumarAColectaAbierta;

// Suma a la colecta abierta toda la colecta automática (los mismos productos y unidades que muestra el panel); queda para revisar y guardar.
async function sumarAutomaticaAColectaAbierta() {
    const col = colectaAbiertaVigente();
    if (!col) { abrirModalColecta(); return; }
    const v = colectaAutomaticaVirtual();
    await abrirModalEditarEnvio(col.id);
    if (edicionCerrada) { showToast('Esa colecta ya cerró: no se puede cambiar.', 'error'); return; }
    let sumados = 0;
    v.filas.forEach(f => {
        if (itemsEnEdicion.some(x => String(x.item_id) === String(f.it.item_id || f.it.id))) return;
        agregarItemCriticoAEdicion(f.it.id, f.unidades, true);
        sumados++;
    });
    showToast(sumados ? `Sumé ${sumados} ${sumados === 1 ? 'producto' : 'productos'} a la colecta. Revisá las unidades y apretá Guardar.` : 'Esos productos ya están en la colecta.', 'info');
}
window.sumarAutomaticaAColectaAbierta = sumarAutomaticaAColectaAbierta;

function agregarItemCriticoAEdicion(itemId, sugUnits, silencioso) {
    if (edicionCerrada) return;
    const it = itemsData.find(x => x.id === itemId);
    if (!it) return;

    const unitsToSend = Math.max(1, sugUnits || 10);

    itemsEnEdicion.push({
        id: null,
        item_id: String(it.item_id || it.id),
        inventory_id: it.inventory_id || null,
        variation_id: it.variation_id || null,
        variation_name: it.variation_name || null,
        sku: it.sku || '',
        title: it.title || 'Producto sin título',
        current_full_stock: parseInt(it.current_stock, 10) || 0,
        vpd: parseFloat(it.vpd) || 0,
        suggested_units: unitsToSend,
        units_to_send: unitsToSend,
        units_per_box: 0,
        box_count: 0
    });

    renderizarItemsEdicion();
    verificarAlertasStockEdicion();
    if (!silencioso) showToast(`Artículo "${it.sku || it.title.substring(0, 25)}" sumado al envío (${unitsToSend} un.).`, "info");
}
window.agregarItemCriticoAEdicion = agregarItemCriticoAEdicion;

function onAjustarSugeridoEdicion(idx, units) {
    if (!itemsEnEdicion[idx]) return;
    onCambiarUnidadesEdicion(idx, units);
    renderizarItemsEdicion();
}
window.onAjustarSugeridoEdicion = onAjustarSugeridoEdicion;

function renderizarItemsEdicion() {
    const tbody = document.getElementById('editarEnvioTbody');
    if (!tbody) return;

    if (itemsEnEdicion.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; padding: 30px; color: var(--text2);">
                    No hay productos en este envío. Podés sumar artículos con el buscador de arriba o desde las sugerencias de quiebre.
                </td>
            </tr>
        `;
        actualizarTotalesEdicion();
        return;
    }

    tbody.innerHTML = itemsEnEdicion.map((it, idx) => {
        const vivo = itemVivoEdicion(it);   // los números de hoy del panel; lo guardado al importar el PDF no trae ventas

        let sugHintHtml = '';
        const sugerido = edicionCerrada ? null : sugeridoEdicion(it);
        const sobra = edicionCerrada || sugerido ? null : sugeridoQuitarEdicion(it);
        if (sobra !== null) {
            const quitar = it.units_to_send - sobra;
            sugHintHtml = `
                <div class="eenv-sug eenv-sug-quitar">
                    <span class="eenv-sug-texto" title="Con lo que ya hay y lo que se vende hasta que entre la colecta, estas unidades pasan tus días de stock objetivo">${sobra > 0 ? 'Sugerido quitar' : 'Sugerido sacarlo'}: <strong>${sobra > 0 ? quitar : it.units_to_send}</strong></span>
                    <button type="button" class="btn btn-secondary btn-xs" style="font-size: 9.5px; padding: 1px 4px; border-radius: 3px;" onclick="${sobra > 0 ? `onAjustarSugeridoEdicion(${idx}, ${sobra})` : `quitarItemDeEdicion(${idx})`}" title="${sobra > 0 ? 'Dejar ' + sobra + ' unidades' : 'Sacar el producto del envío'}">
                        ${sobra > 0 ? 'Ajustar' : 'Sacar'}
                    </button>
                </div>
            `;
        }
        if (sugerido) {
            sugHintHtml = `
                <div class="eenv-sug">
                    <span class="eenv-sug-texto" title="Para cubrir tu stock objetivo con lo que se vende hasta que entre la colecta">Sugerido: <strong>${sugerido}</strong></span>
                    <button type="button" class="btn btn-secondary btn-xs" style="font-size: 9.5px; padding: 1px 4px; border-radius: 3px;" onclick="onAjustarSugeridoEdicion(${idx}, ${sugerido})" title="Ajustar cantidad a unidades sugeridas">
                        Ajustar
                    </button>
                </div>
            `;
        }

        return `
            <tr class="eenv-fila">
                <td class="eenv-art">
                    <div class="eenv-art-linea">
                        ${it.sku ? `<span class="eenv-sku">${escapeHtml(it.sku)}</span>` : ''}
                        <span class="eenv-tit" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</span>
                        ${it.variation_name ? `<span class="eenv-var">${escapeHtml(it.variation_name)}</span>` : ''}
                    </div>
                </td>
                <td class="eenv-num">${Number(vivo ? vivo.current_stock : it.current_full_stock) || 0}</td>
                <td class="eenv-num eenv-suave">${escapeHtml(vivo ? (vivo.vpd_base !== undefined && vivo.vpd_base !== null ? vivo.vpd_base : vivo.vpd) : it.vpd)}</td>
                <td class="eenv-unidades">
                    <div class="eenv-unidades-linea">
                        <input type="number" min="1" max="99999" value="${Number(it.units_to_send) || 1}" ${edicionCerrada ? 'disabled' : ''}
                               oninput="onCambiarUnidadesEdicion(${idx}, this.value)" class="eenv-input">
                        ${sugHintHtml}
                    </div>
                </td>
                <td class="eenv-num">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="quitarItemDeEdicion(${idx})" title="Quitar del envío" style="padding: 2px 7px;" ${edicionCerrada ? 'disabled' : ''}>
                        ✕
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    actualizarTotalesEdicion();
}
window.renderizarItemsEdicion = renderizarItemsEdicion;

function onCambiarUnidadesEdicion(idx, val) {
    if (!itemsEnEdicion[idx]) return;
    const units = Math.max(1, parseInt(val, 10) || 1);
    itemsEnEdicion[idx].units_to_send = units;

    const upb = itemsEnEdicion[idx].units_per_box || 0;
    const boxCount = upb > 0 ? Math.ceil(units / upb) : 1;
    itemsEnEdicion[idx].box_count = boxCount;

    const spanCajas = document.getElementById(`editarItemCajas_${idx}`);
    if (spanCajas) spanCajas.textContent = `${boxCount} cj.`;

    actualizarTotalesEdicion();
}
window.onCambiarUnidadesEdicion = onCambiarUnidadesEdicion;

function onCambiarUnitsPerBoxEdicion(idx, val) {
    if (!itemsEnEdicion[idx]) return;
    const upb = Math.max(0, parseInt(val, 10) || 0);
    itemsEnEdicion[idx].units_per_box = upb;

    const units = itemsEnEdicion[idx].units_to_send || 1;
    const boxCount = upb > 0 ? Math.ceil(units / upb) : 1;
    itemsEnEdicion[idx].box_count = boxCount;

    const spanCajas = document.getElementById(`editarItemCajas_${idx}`);
    if (spanCajas) spanCajas.textContent = `${boxCount} cj.`;

    actualizarTotalesEdicion();
}
window.onCambiarUnitsPerBoxEdicion = onCambiarUnitsPerBoxEdicion;

function quitarItemDeEdicion(idx) {
    if (!itemsEnEdicion[idx]) return;
    const itemQuitado = itemsEnEdicion[idx];
    itemsEnEdicion.splice(idx, 1);
    renderizarItemsEdicion();
    verificarAlertasStockEdicion();
    showToast(`Artículo "${itemQuitado.sku || itemQuitado.title.substring(0, 25)}" quitado del envío.`, "info");
}
window.quitarItemDeEdicion = quitarItemDeEdicion;

// ── Cambios para hacer en Mercado Libre ──────────────────────────────────────────
// Mercado Libre no deja modificar un envío por API: lo que se cambia acá se guarda en EnvioBot, y el envío de ML hay
// que corregirlo a mano en su pantalla. Esta lista dice exactamente qué tocar (producto, código y unidades).
let itemsOriginalesEdicion = [];
let codigoEnvioEnEdicion = '';

function calcularCambiosML(originales, actuales) {
    const clave = it => String(it.inventory_id || '') || ('i:' + String(it.item_id || '') + '|' + String(it.variation_id || ''));
    const unidades = it => parseInt(it.units_to_send, 10) || 0;
    const antes = new Map();
    (originales || []).forEach(it => antes.set(clave(it), it));
    const ahora = new Map();
    (actuales || []).forEach(it => ahora.set(clave(it), it));
    const dato = (it, tipo, uAntes, uAhora) => ({
        tipo: tipo, sku: it.sku || '', codigo_ml: it.inventory_id || '', titulo: it.title || '', antes: uAntes, ahora: uAhora
    });
    const cambios = [];
    ahora.forEach((it, k) => {
        const o = antes.get(k);
        if (!o) cambios.push(dato(it, 'agregar', 0, unidades(it)));
        else if (unidades(o) !== unidades(it)) cambios.push(dato(it, 'cambiar', unidades(o), unidades(it)));
    });
    antes.forEach((o, k) => { if (!ahora.has(k)) cambios.push(dato(o, 'quitar', unidades(o), 0)); });
    return cambios;
}

function textoCambiosML(cambios, codigoEnvio) {
    const m = /^ML-(\d+)/i.exec(String(codigoEnvio || ''));
    const lineas = [`Cambios para hacer en el envío${m ? ' #' + m[1] : ''} de Mercado Libre:`];
    cambios.forEach(c => {
        const quien = [c.sku ? `SKU ${c.sku}` : '', c.codigo_ml ? `Código ML ${c.codigo_ml}` : ''].filter(Boolean).join(' | ');
        const que = c.tipo === 'agregar' ? `AGREGAR ${c.ahora} u.`
            : c.tipo === 'quitar' ? `QUITAR (tenía ${c.antes} u.)`
            : `CAMBIAR de ${c.antes} a ${c.ahora} u.`;
        lineas.push(`- ${que} | ${quien} | ${c.titulo}`);
    });
    return lineas.join('\n');
}

// Cómo se hace cada cambio en la pantalla "Editá los productos de tu envío" de ML (botones y textos como los muestra ML).
function pasoEnML(c) {
    const cod = c.codigo_ml ? `Código ML ${c.codigo_ml}` : (c.sku ? `SKU ${c.sku}` : c.titulo);
    if (c.tipo === 'agregar') return `Tocá "Agregar productos", buscá ${cod} y poné ${c.ahora} u. en "Stock a enviar".`;
    if (c.tipo === 'quitar') return `Marcá la fila de ${cod} y tocá "Eliminar productos".`;
    return `En la fila de ${cod}, poné ${c.ahora} u. en "Stock a enviar" (ahora dice ${c.antes}).`;
}

// Tras guardar, la ventana no se cierra: queda la lista de pasos para Mercado Libre, que es lo que falta.
let guardadoPendienteML = false;

function renderizarCambiosML() {
    const caja = document.getElementById('editarEnvioCambiosML');
    if (!caja) return;
    const cambios = edicionCerrada ? [] : calcularCambiosML(itemsOriginalesEdicion, itemsEnEdicion);
    if (cambios.length === 0) { caja.style.display = 'none'; caja.innerHTML = ''; return; }
    const m = /^ML-(\d+)/i.exec(codigoEnvioEnEdicion);
    const etiqueta = { agregar: 'Agregar', cambiar: 'Cambiar', quitar: 'Quitar' };
    const detalle = c => c.tipo === 'agregar' ? `${escapeHtml(c.ahora)} u.` : c.tipo === 'quitar' ? `tenía ${escapeHtml(c.antes)} u.` : `de ${escapeHtml(c.antes)} a ${escapeHtml(c.ahora)} u.`;
    const quien = c => escapeHtml([c.sku ? 'SKU ' + c.sku : '', c.codigo_ml ? 'Código ML ' + c.codigo_ml : ''].filter(Boolean).join(' · '));
    const abrirML = m ? `<a class="btn btn-secondary btn-sm" href="https://vendedores.mercadolibre.com.ar/shipping/inbounds/${m[1]}/units" target="_blank" rel="noopener">Abrir el envío en Mercado Libre</a>` : '';
    caja.style.display = 'block';
    if (guardadoPendienteML) {
        caja.innerHTML = `<div class="cambios-ml-titulo">Guardado en EnvioBot. Falta un paso: hacerlo en Mercado Libre</div>
            <div class="cambios-ml-sub">Mercado Libre no deja modificar el envío desde acá. Abrilo, hacé estos cambios y tildalos a medida que los hacés. Después tocá Guardar en su pantalla. Tiene que quedar hecho antes del límite que ahí figura.</div>
            <ol class="cambios-ml-lista cambios-ml-pasos">${cambios.map(c => `<li><label><input type="checkbox"> <strong>${etiqueta[c.tipo]}</strong> ${detalle(c)} <span class="cambios-ml-cod">${quien(c)}</span> ${escapeHtml(c.titulo)}</label><div class="cambios-ml-como">${escapeHtml(pasoEnML(c))}</div></li>`).join('')}</ol>
            <div class="cambios-ml-acciones">
                ${abrirML}
                <button type="button" class="btn btn-secondary btn-sm" onclick="imprimirCambiosML()">Imprimir hoja</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="copiarCambiosML()">Copiar cambios</button>
                <button type="button" class="btn btn-sm" style="background: var(--accent); color: #111; font-weight: 800;" onclick="cerrarModalEditarEnvio(true)">Listo, ya lo hice en Mercado Libre</button>
            </div>`;
        return;
    }
    caja.innerHTML = `<div class="cambios-ml-titulo">Cambios para hacer en Mercado Libre</div>
        <div class="cambios-ml-sub">Guardar acá no modifica el envío de Mercado Libre: hay que corregirlo en su pantalla, antes del límite que ahí figura. Al guardar te dejo los pasos a mano.</div>
        <ul class="cambios-ml-lista">${cambios.map(c => `<li><strong>${etiqueta[c.tipo]}</strong> ${detalle(c)} <span class="cambios-ml-cod">${quien(c)}</span> ${escapeHtml(c.titulo)}</li>`).join('')}</ul>
        <div class="cambios-ml-acciones">
            <button type="button" class="btn btn-secondary btn-sm" onclick="imprimirCambiosML()">Imprimir hoja</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="copiarCambiosML()">Copiar cambios</button>
            ${abrirML}
        </div>`;
}

function entrarEnPasoMercadoLibre() {
    guardadoPendienteML = true;
    const modal = document.getElementById('modalEditarEnvio');
    if (modal) modal.classList.add('guardado-pendiente-ml');
    const cancelar = document.getElementById('btnCancelarEdicionEnvio');
    if (cancelar) cancelar.textContent = 'Cerrar';
    renderizarCambiosML();
}

function salirDelPasoMercadoLibre() {
    guardadoPendienteML = false;
    const modal = document.getElementById('modalEditarEnvio');
    if (modal) modal.classList.remove('guardado-pendiente-ml');
    const cancelar = document.getElementById('btnCancelarEdicionEnvio');
    if (cancelar) cancelar.textContent = 'Cancelar';
}

// Lo que Mercado Libre tiene de cada envío (último PDF cargado), guardado en este navegador mientras EnvioBot lleve cambios que todavía
// no se hicieron allá. Sirve para que la hoja de cambios siga diciendo qué hacer aunque cierres y vuelvas a abrir el envío.
function claveBaseML(id) { return 'enviobot_base_ml_' + id; }
function leerBaseML(id) {
    try { const c = JSON.parse(window.localStorage.getItem(claveBaseML(id)) || 'null'); return c && Array.isArray(c.items) ? c.items : null; } catch (e) { return null; }
}
function guardarBaseML(id, items) {
    try { if (!window.localStorage.getItem(claveBaseML(id))) window.localStorage.setItem(claveBaseML(id), JSON.stringify({ ts: Date.now(), items: items })); } catch (e) { /* sin almacenamiento: se compara con lo guardado */ }
}
function borrarBaseML(id) { try { window.localStorage.removeItem(claveBaseML(id)); } catch (e) { /* nada */ } }

// Hoja para imprimir con lo que hay que hacer en Mercado Libre, producto por producto, en columnas y con la acción en negrita.
function imprimirCambiosML() {
    const cambios = calcularCambiosML(itemsOriginalesEdicion, itemsEnEdicion);
    if (cambios.length === 0) { showToast('No hay cambios para hacer en Mercado Libre.', 'info'); return; }
    const m = /^ML-(\d+)/i.exec(codigoEnvioEnEdicion);
    const num = m ? '#' + m[1] : escapeHtml(codigoEnvioEnEdicion);
    const orden = { quitar: 0, cambiar: 1, agregar: 2 };
    const filas = cambios.slice().sort((a, b) => orden[a.tipo] - orden[b.tipo]).map(c => {
        const que = c.tipo === 'agregar' ? 'AGREGAR' : c.tipo === 'quitar' ? 'SACAR' : 'CAMBIAR';
        const hoy = c.tipo === 'agregar' ? '—' : c.antes + ' u.';
        const dejar = c.tipo === 'quitar' ? 'Sacarlo del envío' : c.ahora + ' u.';
        return `<tr><td class="q q-${c.tipo}">${que}</td><td>${escapeHtml(c.titulo)}</td><td>${escapeHtml(c.sku)}</td><td>${escapeHtml(c.codigo_ml)}</td><td class="n">${escapeHtml(hoy)}</td><td class="n d">${escapeHtml(dejar)}</td><td class="t"></td></tr>`;
    }).join('');
    const sum = lista => lista.reduce((a, it) => a + (parseInt(it.units_to_send, 10) || 0), 0);
    const w = window.open('', '_blank');
    if (!w) { showToast('El navegador bloqueó la hoja. Permití ventanas emergentes para imprimirla.', 'error'); return; }
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cambios para Mercado Libre - envío ${num}</title><style>
        body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;} h1{font-size:20px;margin:0 0 4px;} .sub{font-size:13px;color:#444;margin-bottom:14px;}
        table{border-collapse:collapse;width:100%;font-size:13px;} th,td{border:1px solid #888;padding:7px 8px;text-align:left;vertical-align:middle;}
        th{background:#eee;} .n{text-align:right;white-space:nowrap;} .d{font-weight:700;font-size:15px;} .q{font-weight:800;font-size:14px;white-space:nowrap;}
        .q-quitar{color:#b00020;} .q-agregar{color:#0a6b2f;} .t{width:34px;} .tot{margin-top:12px;font-size:13px;} ol{font-size:13px;line-height:1.5;margin:14px 0 0 18px;padding:0;}
        @media print{body{margin:10mm;}}</style></head><body>
        <h1>Cambios para hacer en Mercado Libre: envío ${num}</h1>
        <div class="sub">Impreso el ${escapeHtml(new Date().toLocaleDateString('es-AR'))}. EnvioBot sugiere estos cambios; Mercado Libre no se modifica solo. Tildá cada fila cuando la hagas.</div>
        <table><thead><tr><th>Qué hacer</th><th>Producto</th><th>SKU</th><th>Código ML</th><th>Hoy en Mercado Libre</th><th>Dejar en</th><th>OK</th></tr></thead><tbody>${filas}</tbody></table>
        <div class="tot"><b>Total del envío:</b> ${sum(itemsOriginalesEdicion)} u. en Mercado Libre hoy → <b>${sum(itemsEnEdicion)} u.</b> al terminar.</div>
        <ol><li>Entrá al envío ${num} en Mercado Libre, a "Editá los productos de tu envío".</li><li>Hacé los cambios de la tabla y guardá en Mercado Libre antes del límite que ahí figura.</li><li>Bajá el PDF nuevo (mismo número de envío) y arrastralo a EnvioBot: lo compara y queda igual a Mercado Libre.</li></ol>
        <script>window.onload=function(){window.print();};</scr` + `ipt></body></html>`);
    w.document.close();
}
window.imprimirCambiosML = imprimirCambiosML;

function copiarCambiosML() {
    const cambios = calcularCambiosML(itemsOriginalesEdicion, itemsEnEdicion);
    if (cambios.length === 0) return;
    navigator.clipboard.writeText(textoCambiosML(cambios, codigoEnvioEnEdicion))
        .then(() => showToast('Cambios copiados.', 'success'))
        .catch(() => showToast('No se pudo copiar automáticamente.', 'error'));
}
window.copiarCambiosML = copiarCambiosML;

// ── Lo que permite la cita ───────────────────────────────────────────────────────
// Mercado Libre muestra "Tu cita permite entre X y Y u." al editar el envío. No está en la API ni en el PDF: con dos colectas
// reales resultó ser el 30 % arriba y abajo de lo declarado al agendar (no del total actual). Es una deducción, por eso se
// marca como calculado y se puede corregir a mano con lo que muestre Mercado Libre.
let citaEnEdicion = null;        // lo que guardó el servidor (calculado o corregido)
let citaCorregida;               // undefined = sin tocar; {min,max} = corregida acá; null = volver al cálculo

function rangoCitaML(declarado) {
    const d = parseInt(declarado, 10) || 0;
    if (d <= 0) return null;
    return { min: Math.floor(d * 70 / 100), max: Math.ceil(d * 130 / 100) };
}

function estadoCitaML(total, rango) {
    const t = parseInt(total, 10) || 0;
    if (t < rango.min) return { estado: 'bajo', faltan: rango.min - t, sobran: 0 };
    if (t > rango.max) return { estado: 'alto', faltan: 0, sobran: t - rango.max };
    return { estado: 'ok', faltan: 0, sobran: 0 };
}

function citaVigenteEdicion() {
    if (citaCorregida) return { min: citaCorregida.min, max: citaCorregida.max, manual: true, estimada: false };
    if (citaCorregida === undefined && citaEnEdicion) return { min: citaEnEdicion.min, max: citaEnEdicion.max, manual: !!citaEnEdicion.manual, estimada: false };
    // Sin total declarado guardado: se estima con lo que había al abrir la ventana (puede no ser lo que se declaró).
    const base = (itemsOriginalesEdicion || []).reduce((a, it) => a + (parseInt(it.units_to_send, 10) || 0), 0);
    const r = rangoCitaML(base);
    return r ? { min: r.min, max: r.max, manual: false, estimada: true } : null;
}

function renderizarCitaML() {
    const caja = document.getElementById('editarEnvioCita');
    if (!caja) return;
    if (edicionCerrada || !/^ML-/i.test(codigoEnvioEnEdicion)) { caja.style.display = 'none'; caja.innerHTML = ''; return; }
    const cita = citaVigenteEdicion();
    if (!cita) { caja.style.display = 'none'; caja.innerHTML = ''; return; }
    const total = itemsEnEdicion.reduce((a, it) => a + (parseInt(it.units_to_send, 10) || 0), 0);
    const e = estadoCitaML(total, cita);
    const origen = cita.manual ? 'Rango cargado a mano.' : (cita.estimada ? 'Calculado con lo cargado (30 % sobre lo que había al abrir); puede no coincidir con Mercado Libre.' : 'Calculado: 30 % sobre lo declarado al agendar.');
    const msg = e.estado === 'ok' ? `Con ${Number(total)} u. estás dentro de la cita.`
        : e.estado === 'bajo' ? `Con ${Number(total)} u. te faltan ${Number(e.faltan)} para entrar en la cita.`
        : `Con ${Number(total)} u. te pasás ${Number(e.sobran)} de lo que permite la cita.`;
    const abierto = caja.querySelector('details') && caja.querySelector('details').open;
    caja.style.display = 'block';
    caja.className = 'cita-ml cita-' + e.estado;
    caja.innerHTML = `<div class="cita-ml-linea"><strong>Tu cita permite entre ${Number(cita.min)} y ${Number(cita.max)} u.</strong> <span class="cita-ml-msg">${escapeHtml(msg)}</span></div>
        <div class="cita-ml-sub">${escapeHtml(origen)}</div>
        <details class="cita-ml-corregir"${abierto ? ' open' : ''}><summary>Corregir el rango de cantidades</summary>
            <div class="cita-ml-campos">
                <label>Mínimo <input type="number" min="0" id="citaMinEdicion" value="${Number(cita.min)}"></label>
                <label>Máximo <input type="number" min="0" id="citaMaxEdicion" value="${Number(cita.max)}"></label>
                <button type="button" class="btn btn-secondary btn-sm" onclick="corregirCitaML()">Usar este rango</button>
                ${cita.manual ? '<button type="button" class="btn btn-secondary btn-sm" onclick="corregirCitaML(true)">Volver al cálculo</button>' : ''}
            </div>
            <div class="cita-ml-sub">Se guarda al apretar Guardar Cambios.</div>
        </details>`;
}

function corregirCitaML(volverAlCalculo) {
    if (volverAlCalculo) {
        citaCorregida = null;
    } else {
        const mn = parseInt(document.getElementById('citaMinEdicion')?.value, 10);
        const mx = parseInt(document.getElementById('citaMaxEdicion')?.value, 10);
        if (!(mn >= 0) || !(mx >= mn)) { showToast('El mínimo no puede ser mayor que el máximo.', 'error'); return; }
        citaCorregida = { min: mn, max: mx };
    }
    renderizarCitaML();
}
window.corregirCitaML = corregirCitaML;

function actualizarTotalesEdicion() {
    const totalItems = itemsEnEdicion.length;
    const totalUnits = itemsEnEdicion.reduce((acc, it) => acc + (it.units_to_send || 0), 0);
    const totalBoxes = itemsEnEdicion.reduce((acc, it) => acc + (it.box_count || 0), 0);

    const elItems = document.getElementById('editarEnvioTotalItems');
    const elUnits = document.getElementById('editarEnvioTotalUnits');
    const elBoxes = document.getElementById('editarEnvioTotalBoxes');

    if (elItems) elItems.textContent = totalItems;
    if (elUnits) elUnits.textContent = `${totalUnits} un.`;
    if (elBoxes) elBoxes.textContent = `${totalBoxes} cajas`;
    renderizarCitaML();
    renderizarCambiosML();
}

function onBuscarArticuloParaAgregar(query) {
    const contenedor = document.getElementById('editarEnvioResultadosBusqueda');
    if (!contenedor) return;

    const q = (query || '').trim().toLowerCase();
    if (q.length < 2) {
        contenedor.innerHTML = '';
        contenedor.style.display = 'none';
        return;
    }

    if (!Array.isArray(itemsData) || itemsData.length === 0) {
        contenedor.innerHTML = `<div style="padding: 10px; color: var(--text2); font-size: 12px;">No hay productos cargados en el catálogo.</div>`;
        contenedor.style.display = 'block';
        return;
    }

    // Filtrar excluyendo los que ya están en el envío
    const idsEnEdicion = new Set(itemsEnEdicion.map(it => String(it.item_id)));
    const skusEnEdicion = new Set(itemsEnEdicion.map(it => (it.sku || '').toLowerCase()).filter(Boolean));

    const matches = itemsData.filter(it => {
        const itemIdStr = String(it.item_id || it.id);
        const itemSku = (it.sku || '').toLowerCase();
        if (idsEnEdicion.has(itemIdStr)) return false;
        if (itemSku && skusEnEdicion.has(itemSku)) return false;

        const titleMatch = (it.title || '').toLowerCase().includes(q);
        const skuMatch = itemSku.includes(q);
        const idMatch = itemIdStr.toLowerCase().includes(q);
        return titleMatch || skuMatch || idMatch;
    }).slice(0, 15);

    if (matches.length === 0) {
        contenedor.innerHTML = `<div style="padding: 10px; color: var(--text2); font-size: 12px; text-align: center;">No se encontraron artículos que coincidan con "${query}".</div>`;
        contenedor.style.display = 'block';
        return;
    }

    contenedor.innerHTML = matches.map(it => {
        const skuText = it.sku ? `SKU: ${it.sku}` : 'Sin SKU';
        return `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--border); gap: 10px; cursor: pointer;" 
                 onmouseover="this.style.background='rgba(255,255,255,0.04)'" 
                 onmouseout="this.style.background='transparent'">
                <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 12.5px; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${it.title}</div>
                    <div style="font-size: 11px; color: var(--text2); display: flex; gap: 8px; margin-top: 2px;">
                        <span style="color: var(--accent); font-family: monospace;">${skuText}</span>
                        <span>Stock Full: <strong>${it.current_stock || 0}</strong></span>
                        <span>VPD: <strong>${it.vpd || 0}</strong></span>
                    </div>
                </div>
                <button type="button" class="btn btn-sm" style="background: var(--accent); color: #111; font-weight: 700; padding: 4px 10px; font-size: 11px;" 
                        onclick="agregarItemAEdicion(${it.id})">
                    + Agregar
                </button>
            </div>
        `;
    }).join('');
    contenedor.style.display = 'block';
}
window.onBuscarArticuloParaAgregar = onBuscarArticuloParaAgregar;

function agregarItemAEdicion(itemId) {
    const it = itemsData.find(x => x.id === itemId);
    if (!it) return;

    const unitsToSend = 10;

    itemsEnEdicion.push({
        id: null,
        item_id: String(it.item_id || it.id),
        inventory_id: it.inventory_id || null,
        variation_id: it.variation_id || null,
        variation_name: it.variation_name || null,
        sku: it.sku || '',
        title: it.title || 'Producto sin título',
        current_full_stock: parseInt(it.current_stock, 10) || 0,
        vpd: parseFloat(it.vpd) || 0,
        suggested_units: parseInt(it.suggested_units, 10) || 0,
        units_to_send: unitsToSend,
        units_per_box: 0,
        box_count: 0
    });

    const searchInput = document.getElementById('editarEnvioBuscarInput');
    if (searchInput) searchInput.value = '';
    const contenedor = document.getElementById('editarEnvioResultadosBusqueda');
    if (contenedor) {
        contenedor.innerHTML = '';
        contenedor.style.display = 'none';
    }

    renderizarItemsEdicion();
    verificarAlertasStockEdicion();
    showToast(`Artículo "${it.sku || it.title.substring(0, 25)}" sumado al envío.`, "info");
}
window.agregarItemAEdicion = agregarItemAEdicion;

async function guardarEdicionEnvio() {
    if (edicionCerrada) return;
    if (!shipmentEnEdicionId) {
        alert("Error interno: no se encontró ID del envío en edición.");
        return;
    }

    if (itemsEnEdicion.length === 0) {
        alert("El envío debe contener al menos un producto con unidades mayor a cero.");
        return;
    }

    const fechaRetiro = document.getElementById('editarEnvioFechaRetiro')?.value || null;
    const packagingType = 'unidades';
    const carrierNotes = (document.getElementById('editarEnvioNotas')?.value || '').trim();

    const payload = {
        pickup_date: fechaRetiro,
        packaging_type: packagingType,
        carrier_notes: carrierNotes,
        ...(citaCorregida !== undefined ? { cita_min: citaCorregida ? citaCorregida.min : null, cita_max: citaCorregida ? citaCorregida.max : null } : {}),
        items: itemsEnEdicion.map(it => ({
            item_id: it.item_id,
            inventory_id: it.inventory_id,
            variation_id: it.variation_id,
            variation_name: it.variation_name,
            sku: it.sku,
            title: it.title,
            current_full_stock: it.current_full_stock,
            vpd: it.vpd,
            suggested_units: it.suggested_units,
            units_to_send: it.units_to_send,
            units_per_box: 0,
            box_count: 0
        }))
    };

    const btnGuardar = document.getElementById('btnGuardarEdicionEnvio');
    if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.textContent = 'Guardando...';
    }

    const token = getToken();
    try {
        const res = await fetch(`${API_BASE}/full/inbound/shipments/${shipmentEnEdicionId}`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.ok) {
            showToast("Envío actualizado correctamente.", "success");
            const faltaEnML = calcularCambiosML(itemsOriginalesEdicion, itemsEnEdicion).length > 0;
            if (faltaEnML) { guardarBaseML(shipmentEnEdicionId, itemsOriginalesEdicion); entrarEnPasoMercadoLibre(); }   // queda abierta con los pasos de Mercado Libre
            else { borrarBaseML(shipmentEnEdicionId); cerrarModalEditarEnvio(true); }
            // Actualizar tabla principal de stock para reflejar nuevo stock en preparación / tránsito
            if (typeof cargarDatos === 'function') cargarDatos();
        } else {
            alert(data.error || "No se pudo actualizar el envío.");
        }
    } catch (e) {
        alert("Error de conexión al guardar cambios: " + e.message);
    } finally {
        if (btnGuardar) {
            btnGuardar.disabled = false;
            btnGuardar.textContent = 'Guardar Cambios';
        }
    }
}
window.guardarEdicionEnvio = guardarEdicionEnvio;

function cerrarModalInboundUpgrade() {
    const modal = document.getElementById('modalInboundUpgrade');
    if (modal) modal.style.display = 'none';
}

function solicitarActivacionInboundWhatsApp() {
    const telefono = "5491148462800";
    const texto = encodeURIComponent("¡Hola Guillermo! Me interesa activar el Módulo Pago de Colectas y Envíos a Full de EnvioBot para mi cuenta. ¿Cómo hacemos?");
    window.open(`https://wa.me/${telefono}?text=${texto}`, '_blank');
}

function abrirModalExplicacionColecta() {
    const modal = document.getElementById('modalExplicacionColecta');
    if (modal) modal.style.display = 'flex';
}

function cerrarModalExplicacionColecta() {
    const modal = document.getElementById('modalExplicacionColecta');
    if (modal) modal.style.display = 'none';
}

// ── Modal de Configuración General y Pestañas ───────────────────────
let tiposAvisoWA = [];            // catálogo de avisos (lo manda el servidor)
let avisosEditablesWA = false;    // false hasta que se aplique la migración 003
let recipientsData = [
    { id: 1, name: "Guillermo (Dueño)", phone: "+54 9 11 5555-0001", role: "admin", warehouse_filter: "all", is_verified: 1 },
    { id: 2, name: "Marcos (Depósito)", phone: "+54 9 11 4444-0002", role: "deposito", warehouse_filter: "meli_full", is_verified: 1 }
];
let currentPlanTier = 'pro'; // trial: 1, pro: 2, enterprise: 10
const PLAN_LIMITS = { trial: 1, pro: 2, enterprise: 10 };   // solo de respaldo: manda el límite que informa el servidor
let maxDestinatariosWA = 0;                                 // límite de números de la agenda, según el servidor

function abrirConfiguracion(initialTab = 'meli') {
    document.getElementById('configModal').style.display = 'flex';
    switchConfigTab(initialTab);
    renderizarConfiguracionMeLi();
    renderizarTablaConfiguracionDepositos();
    cargarSettingsBackend();
    cargarDestinatariosBackend();
    cargarAjustesColecta();
}

function cerrarConfiguracion() {
    document.getElementById('configModal').style.display = 'none';
}

async function cargarSettingsBackend() {
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/settings`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok && data.settings) {
            const s = data.settings;
            const leadEl = document.getElementById('cfgLeadTime');
            if (leadEl && s.default_lead_time_days !== undefined) {
                leadEl.value = s.default_lead_time_days;
            }
            const safetyEl = document.getElementById('cfgSafetyStock');
            if (safetyEl && s.default_safety_stock_days !== undefined) {
                safetyEl.value = s.default_safety_stock_days;
            }
            const emailEl = document.getElementById('cfgEmail');
            if (emailEl && s.alert_email) {
                emailEl.value = s.alert_email;
            }
            const syncEl = document.getElementById('cfgSyncFrequency');
            if (syncEl && s.sync_frequency_hours !== undefined) {
                syncEl.value = String(s.sync_frequency_hours);
            }
            actualizarEstadoVerificacionEmail(s.email_verified);

            // Sincronizar branding y co-branding personalizado
            if (s.brand_enabled !== undefined) {
                const branding = {
                    brand_enabled: Boolean(s.brand_enabled),
                    brand_name: s.brand_name || '',
                    brand_logo_url: s.brand_logo_url || '',
                    brand_primary_color: s.brand_primary_color || '',
                    brand_show_powered_by: s.brand_show_powered_by !== undefined ? Boolean(s.brand_show_powered_by) : true
                };
                window.currentBranding = branding;
                localStorage.setItem('enviobot_client_branding', JSON.stringify(branding));
                aplicarBrandingUI(branding);
            }

            // Sincronizar depósitos reales guardados en MariaDB
            if (Array.isArray(s.warehouses) && s.warehouses.length > 0) {
                s.warehouses.forEach(wh => {
                    const whCode = wh.code || wh.id;
                    WAREHOUSES[whCode] = {
                        id: whCode,
                        dbId: wh.id,
                        name: wh.name,
                        city: wh.city || '',
                        defaultTransit: wh.transit_days !== undefined ? wh.transit_days : 5,
                        defaultTarget: wh.target_stock_days !== undefined ? wh.target_stock_days : (s.target_coverage_days || 30)
                    };
                });
                poblarSelectoresDepositos();
                renderizarTablaConfiguracionDepositos();
            }
        }
    } catch (e) {
        console.error("Error cargando settings:", e);
    }
}

let horarioDuenoWA = { dias: '0,1,2,3,4', desde: '08:30', hasta: '18:00' };
let invitarAppHabilitado = false;
let puedeEditarDestinatarios = true;

async function cargarDestinatariosBackend() {
    const token = getToken();
    if (!token) return;
    try {
        const res = await fetch(`${API_BASE}/full/recipients`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok && Array.isArray(data.recipients)) {
            recipientsData = data.recipients;
            if (data.plan_tier) currentPlanTier = data.plan_tier;
            if (data.max_allowed) maxDestinatariosWA = Number(data.max_allowed);
            if (data.owner_schedule) horarioDuenoWA = data.owner_schedule;
            invitarAppHabilitado = !!data.app_invite_enabled;
            puedeEditarDestinatarios = data.can_edit !== false;
            cargarColectaMail();
            cargarColectaWA();
            tiposAvisoWA = Array.isArray(data.tipos_aviso) ? data.tipos_aviso : [];
            avisosEditablesWA = !!data.avisos_editables;
            renderizarDestinatariosWA();
        }
    } catch (e) {
        console.error("Error cargando destinatarios:", e);
    }
}

function actualizarEstadoVerificacionEmail(isVerified) {
    const badge = document.getElementById('cfgEmailVerifiedBadge');
    const btnConfirm = document.getElementById('btnVerifyEmailModal');
    if (!badge) return;

    if (isVerified) {
        badge.className = 'badge badge-ok';
        badge.textContent = 'Verificado';
        if (btnConfirm) btnConfirm.style.display = 'none';
    } else {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Pendiente';
        if (btnConfirm) btnConfirm.style.display = 'inline-flex';
    }
}

function abrirModalVerificarEmail() {
    const emailInput = document.getElementById('cfgEmail');
    const email = emailInput ? emailInput.value.trim() : '';
    if (!email) {
        alert("Por favor indicá tu casilla de correo antes de verificar.");
        return;
    }
    const target = document.getElementById('verifyPromptEmailText');
    if (target) target.textContent = email;
    const codeInput = document.getElementById('verifyPromptCodeInput');
    if (codeInput) {
        codeInput.value = '';
        setTimeout(() => codeInput.focus(), 150);
    }
    const modal = document.getElementById('modalVerificarEmailPrompt');
    if (modal) modal.style.display = 'flex';
}

function cerrarModalVerificarEmail() {
    const modal = document.getElementById('modalVerificarEmailPrompt');
    if (modal) modal.style.display = 'none';
}

async function confirmarCodigoEmailManual() {
    const emailInput = document.getElementById('cfgEmail');
    const email = emailInput ? emailInput.value.trim() : '';
    const codeInput = document.getElementById('verifyPromptCodeInput');
    const code = codeInput ? codeInput.value.trim() : '';

    if (!code || code.length !== 6) {
        alert("Por favor ingresá el código de 6 dígitos que enviamos a tu correo.");
        if (codeInput) codeInput.focus();
        return;
    }

    const token = getToken();
    try {
        let headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}/full/verify/check-email`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ code: code, email: email })
        });
        const data = await res.json();
        if (data.ok && data.verified) {
            actualizarEstadoVerificacionEmail(true);
            cerrarModalVerificarEmail();
            alert("¡Casilla de correo vinculada y confirmada con éxito!");
        } else {
            alert(data.error || "Código incorrecto o vencido.");
        }
    } catch (e) {
        alert("Error de conexión: " + e.message);
    }
}

async function solicitarReenvioCodigoEmail(e) {
    if (e) e.preventDefault();
    const emailInput = document.getElementById('cfgEmail');
    const email = emailInput ? emailInput.value.trim() : '';
    if (!email) {
        alert("Completá tu correo electrónico primero.");
        return;
    }

    const token = getToken();
    try {
        let headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}/full/verify/send-email`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ email: email })
        });
        const data = await res.json();
        if (data.ok) {
            alert(`Código de vinculación reenviado a ${email}.\nRevisá tu bandeja de entrada o spam.`);
        } else {
            alert(data.error || "No se pudo reenviar el código.");
        }
    } catch (e) {
        alert("Error de conexión: " + e.message);
    }
}

function renderizarTablaConfiguracionDepositos() {
    const tbody = document.getElementById('cfgDepotsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    Object.values(WAREHOUSES).forEach(wh => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong style="color: var(--text); font-size: 13.5px;">${wh.name}</strong><br>
                <small style="color: var(--text2); font-size: 11.5px;">Código: ${wh.id}</small>
            </td>
            <td style="color: var(--text2); font-size: 12.5px;">${wh.city || '—'}</td>
            <td style="text-align: center; white-space: nowrap;">
                <span style="display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
                    <input type="number" min="1" max="99" class="input-days-2digit" 
                           id="cfgTransit_${wh.id}" value="${wh.defaultTransit}"
                           oninput="if(this.value.length>2) this.value=this.value.slice(0,2);"
                           title="Días de demora del flete a este depósito">
                    <span style="color: var(--text2); font-size: 12px; font-weight: 600;">d</span>
                </span>
            </td>
            <td style="text-align: center; white-space: nowrap;">
                <span style="display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
                    <input type="number" min="1" max="99" class="input-days-2digit" 
                           id="cfgTarget_${wh.id}" value="${wh.defaultTarget}"
                           oninput="if(this.value.length>2) this.value=this.value.slice(0,2);"
                           title="Días de stock a cubrir para este depósito">
                    <span style="color: var(--text2); font-size: 12px; font-weight: 600;">d</span>
                </span>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function switchConfigTab(tab) {
    const tabMeli = document.getElementById('configTabMeli');
    const tabGeneral = document.getElementById('configTabGeneral');
    const tabWA = document.getElementById('configTabWhatsapp');
    const tabTeam = document.getElementById('configTabTeam');
    const tabBranding = document.getElementById('configTabBranding');

    const btnMeli = document.getElementById('tabBtnMeli');
    const btnGeneral = document.getElementById('tabBtnGeneral');
    const btnWA = document.getElementById('tabBtnWhatsapp');
    const btnTeam = document.getElementById('tabBtnTeam');
    const btnBranding = document.getElementById('tabBtnBranding');

    const btnSave = document.getElementById('btnConfigSave');
    const btnCancel = document.getElementById('btnConfigCancel');

    [btnMeli, btnGeneral, btnWA, btnTeam, btnBranding].forEach(b => { if (b) b.classList.remove('active'); });
    [tabMeli, tabGeneral, tabWA, tabTeam, tabBranding].forEach(t => { if (t) t.style.display = 'none'; });

    if (tab === 'meli') {
        if (tabMeli) tabMeli.style.display = 'block';
        if (btnMeli) btnMeli.classList.add('active');
        if (btnSave) btnSave.style.display = 'none';
        if (btnCancel) btnCancel.textContent = 'Cerrar';
        renderizarConfiguracionMeLi();
    } else if (tab === 'general') {
        if (tabGeneral) tabGeneral.style.display = 'block';
        if (btnGeneral) btnGeneral.classList.add('active');
        if (btnSave) btnSave.style.display = 'inline-block';
        if (btnCancel) btnCancel.textContent = 'Cancelar';
        renderizarTablaConfiguracionDepositos();
    } else if (tab === 'whatsapp') {
        if (tabWA) tabWA.style.display = 'block';
        if (btnWA) btnWA.classList.add('active');
        if (btnSave) btnSave.style.display = 'none';
        if (btnCancel) btnCancel.textContent = 'Cerrar';
        renderizarDestinatariosWA();
        cargarColectaWA();
    } else if (tab === 'team') {
        if (tabTeam) tabTeam.style.display = 'block';
        if (btnTeam) btnTeam.classList.add('active');
        if (btnSave) btnSave.style.display = 'none';
        if (btnCancel) btnCancel.textContent = 'Cerrar';
        cargarEquipoNuevo();
    } else if (tab === 'branding') {
        if (tabBranding) tabBranding.style.display = 'block';
        if (btnBranding) btnBranding.classList.add('active');
        if (btnSave) btnSave.style.display = 'inline-block';
        if (btnCancel) btnCancel.textContent = 'Cancelar';
        cargarBrandingEnFormulario();
    }
}

// ── EQUIPO: personas del negocio, rol en Full, cuentas que ven e invitaciones ──
// Solo aparece si el admin prendió "equipo" para este abono; si no, queda la pantalla vieja.
let _equipo = null;
const _EQ_ROLES = {
    admin: ['Administrador', 'Gestiona el equipo, las cuentas, los destinatarios y la configuración.'],
    operator: ['Operador', 'Trabaja con los productos, las colectas y la sincronización. No gestiona equipo ni cuentas.'],
    viewer: ['Solo ver', 'Consulta el panel sin modificar nada.']
};
const _EQ_TIPO = { titular: 'Titular', colaborador: 'Colaborador de Full', usuario_pedidos: 'Usuario de Pedidos' };

function eqEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function eqFetch(ruta, metodo, cuerpo) {
    const opts = { method: metodo || 'GET', headers: { 'Authorization': `Bearer ${getToken()}` } };
    if (cuerpo !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(cuerpo); }
    return fetch(`${API_BASE}${ruta}`, opts).then(r => r.json());
}

async function cargarEquipoNuevo() {
    const nuevo = document.getElementById('equipoNuevoBox');
    const viejo = document.getElementById('equipoLegacy');
    if (!nuevo || !viejo) { cargarMiembrosEquipo(); return; }
    try {
        const e = getToken() ? await eqFetch('/full/equipo/estado') : { habilitado: false };
        if (e.ok && e.habilitado) {
            nuevo.style.display = 'block';
            viejo.style.display = 'none';
            await recargarEquipo();
            return;
        }
    } catch (err) { /* sin conexión o sin la función: pantalla vieja */ }
    nuevo.style.display = 'none';
    viejo.style.display = 'block';
    cargarMiembrosEquipo();
}

async function recargarEquipo() {
    const box = document.getElementById('equipoNuevoBox');
    const d = await eqFetch('/full/equipo');
    if (!d.ok) { box.textContent = d.error || 'No se pudo cargar el equipo.'; return; }
    _equipo = d;
    const formAbierto = !!(document.getElementById('equipoForm') && document.getElementById('equipoForm').innerHTML);
    box.innerHTML = `
        <div class="eq-barra">
            <h4 style="font-size: 14.5px; font-weight: 700; color: var(--text); margin: 0;">Equipo de ${eqEsc(d.negocio || 'tu negocio')}</h4>
            ${d.soy_admin ? `<button type="button" class="btn btn-secondary btn-sm" onclick="equipoAbrirForm()">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align: -2px;"><path d="M12 5v14M5 12h14"/></svg> Invitar persona</button>` : ''}
        </div>
        <div class="eq-nota">Cada persona entra con su propio email y contraseña. Elegís qué rol tiene en EnvioBot Full y qué cuentas de MercadoLibre ve. Las cuentas las conectan los administradores.</div>
        <div id="equipoForm"></div>
        <div id="equipoLista"></div>
        <div id="equipoPend"></div>`;
    pintarEquipo();
    if (formAbierto) equipoAbrirForm();
}

function pintarEquipo() {
    const d = _equipo;
    document.getElementById('equipoLista').innerHTML = d.miembros.map(m => {
        const ini = (m.nombre || '?').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase();
        const editable = d.soy_admin && m.tipo !== 'titular';
        const opciones = (m.rol === 'none' ? '<option value="none" selected>Sin acceso a Full</option>' : '') +
            d.roles.map(r => `<option value="${r.codigo}"${r.codigo === m.rol ? ' selected' : ''}>${eqEsc(r.nombre)}</option>`).join('');
        const rolHtml = editable
            ? `<select class="filter-select" style="font-size: 12px; padding: 5px 8px;" onchange="equipoCambiarRol(${m.id}, this.value)" aria-label="Rol de ${eqEsc(m.nombre)}">${opciones}</select>`
            : `<span class="eq-estado">${m.rol === 'none' ? 'Sin acceso a Full' : eqEsc((_EQ_ROLES[m.rol] || [m.rol])[0])}</span>`;
        const quitar = editable && !m.soy_yo && m.rol !== 'none'
            ? `<a class="eq-link" onclick="equipoQuitar(${m.id})">Quitar de Full</a>` : '';
        let cuentasHtml;
        if (m.rol === 'none') {
            cuentasHtml = '<div class="eq-cuenta">Todavía no tiene acceso a EnvioBot Full. Elegí un rol para darle acceso.</div>';
        } else if (m.rol === 'admin') {
            cuentasHtml = '<div class="eq-cuenta">Ve todas las cuentas del negocio (los administradores ven y conectan cualquiera).</div>';
        } else if (!d.cuentas.length) {
            cuentasHtml = '<div class="eq-cuenta">Todavía no hay cuentas de MercadoLibre conectadas en el negocio.</div>';
        } else {
            cuentasHtml = d.cuentas.map(c => {
                const hab = m.habilitadas.some(h => h.platform === c.platform && h.external_id === c.external_id);
                const id = `eqc-${m.id}-${c.platform}-${eqEsc(c.external_id)}`;
                return `<div class="eq-cuenta"><input type="checkbox" id="${id}" data-p="${eqEsc(c.platform)}" data-e="${eqEsc(c.external_id)}"
                    ${hab ? 'checked' : ''} ${editable ? '' : 'disabled'} onchange="equipoGuardarCuentas(${m.id})">
                    <label for="${id}">${eqEsc(c.nombre)}</label></div>`;
            }).join('');
        }
        return `<div class="eq-fila" id="eqm-${m.id}">
            <div class="eq-av" aria-hidden="true">${eqEsc(ini)}</div>
            <div class="eq-cuerpo">
                <div class="eq-cab">
                    <div>
                        <div class="eq-nombre">${eqEsc(m.nombre)}<span class="eq-etiqueta">${eqEsc(_EQ_TIPO[m.tipo] || '')}</span>${m.soy_yo ? '<span class="eq-etiqueta eq-yo">Vos</span>' : ''}</div>
                        <div class="eq-mail">${eqEsc(m.email)}</div>
                    </div>
                    <div class="eq-ctrl">${rolHtml}${quitar}</div>
                </div>
                <div class="eq-cuentas"><div style="margin-bottom: 2px;">Cuentas de MercadoLibre que ve</div>${cuentasHtml}</div>
            </div>
        </div>`;
    }).join('');

    document.getElementById('equipoPend').innerHTML = d.pendientes.length
        ? `<div style="font-size: 13px; font-weight: 700; color: var(--text); margin: 14px 0 4px;">Invitaciones sin usar</div>` + d.pendientes.map(p => `
            <div class="eq-pend">
                <span><b style="color: var(--text);">${eqEsc(p.nombre || '')}</b> · ${eqEsc((_EQ_ROLES[p.rol] || [''])[0])}
                    ${p.email ? ' · ' + eqEsc(p.email) : ''}${p.celular ? ' · ' + eqEsc(p.celular) : ''}
                    · vence ${new Date(p.vence).toLocaleDateString('es-AR')}</span>
                <span class="eq-ctrl">
                    <a class="eq-link" onclick="equipoCopiar('${eqEsc(p.code)}')">Copiar link</a>
                    ${p.celular ? `<a class="eq-link" onclick="equipoReenviarWhatsApp(${p.id})">Reenviar por WhatsApp</a>` : ''}
                    ${d.soy_admin ? `<a class="eq-link" onclick="equipoCancelar(${p.id})">Cancelar</a>` : ''}
                </span>
            </div>`).join('')
        : '';
}

async function equipoCambiarRol(id, rol) {
    const d = await eqFetch(`/full/equipo/miembros/${id}`, 'PUT', { rol });
    if (!d.ok) showToast(d.error || 'No se pudo cambiar el rol.', 'error');
    await recargarEquipo();
}

async function equipoGuardarCuentas(id) {
    const fila = document.getElementById(`eqm-${id}`);
    const cuentas = [...fila.querySelectorAll('input[type=checkbox]:checked')].map(i => ({ platform: i.dataset.p, external_id: i.dataset.e }));
    const d = await eqFetch(`/full/equipo/miembros/${id}`, 'PUT', { cuentas });
    showToast(d.ok ? 'Cuentas guardadas.' : (d.error || 'No se pudo guardar.'), d.ok ? 'success' : 'error');
    await recargarEquipo();
}

async function equipoQuitar(id) {
    const m = _equipo.miembros.find(x => x.id === id);
    if (!(await confirmarConDeshacer(`Se saca a ${m ? m.nombre : 'esta persona'} de EnvioBot Full.`))) return;
    const d = await eqFetch(`/full/equipo/miembros/${id}`, 'DELETE');
    if (!d.ok) showToast(d.error || 'No se pudo quitar.', 'error');
    await recargarEquipo();
}

async function equipoCancelar(id) {
    if (!(await confirmarConDeshacer('Se cancela la invitación y su link deja de funcionar.'))) return;
    const d = await eqFetch(`/full/equipo/invitaciones/${id}`, 'DELETE');
    if (!d.ok) showToast(d.error || 'No se pudo cancelar.', 'error');
    await recargarEquipo();
}

function equipoAbrirForm() {
    const form = document.getElementById('equipoForm');
    if (!form) return;
    const d = _equipo;
    form.innerHTML = `<div class="eq-form">
        <div style="font-size: 13px; font-weight: 700; color: var(--text); margin-bottom: 10px;">Invitar a una persona</div>
        <div class="eq-campos">
            <div><label for="eqNombre">Nombre</label><input id="eqNombre" class="filter-input" style="width: 100%;" autocomplete="off" placeholder="Ej: Dani"></div>
            <div><label for="eqCelular">Celular (para WhatsApp)</label><input id="eqCelular" class="filter-input" style="width: 100%;" inputmode="tel" autocomplete="off" placeholder="Ej: 11 5555 0000"></div>
            <div><label for="eqEmail">Email (opcional)</label><input id="eqEmail" type="email" class="filter-input" style="width: 100%;" autocomplete="off" placeholder="nombre@correo.com"></div>
        </div>
        <div class="eq-tit">Qué rol tiene en EnvioBot Full</div>
        <div class="eq-roles">${d.roles.map(r => `
            <label class="eq-rol"><b><input type="radio" name="eqRol" value="${r.codigo}"${r.codigo === 'operator' ? ' checked' : ''}>${eqEsc(_EQ_ROLES[r.codigo][0])}</b>${eqEsc(_EQ_ROLES[r.codigo][1])}</label>`).join('')}</div>
        <div class="eq-tit">Cuentas de MercadoLibre que ve</div>
        <div id="eqCuentasInv">${d.cuentas.length ? d.cuentas.map(c => `
            <div class="eq-cuenta"><input type="checkbox" id="eqi-${c.platform}-${eqEsc(c.external_id)}" data-p="${eqEsc(c.platform)}" data-e="${eqEsc(c.external_id)}" checked>
            <label for="eqi-${c.platform}-${eqEsc(c.external_id)}">${eqEsc(c.nombre)}</label></div>`).join('')
            : '<div class="eq-cuenta">Todavía no hay cuentas conectadas en el negocio.</div>'}</div>
        <div class="eq-acciones">
            <button type="button" class="btn btn-sm" onclick="equipoEnviar('whatsapp')">Enviar por WhatsApp</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="equipoEnviar('email')">Enviar por email</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="equipoEnviar('link')">Solo copiar el link</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('equipoForm').innerHTML = ''">Cerrar</button>
        </div>
        <div class="eq-nota" style="margin: 10px 0 0;">La persona recibe un link que vale 7 días y sirve una sola vez. Al abrirlo elige su contraseña y entra directo.</div>
    </div>`;
    document.getElementById('eqNombre').focus();
}

function equipoLinkInvitacion(code) {
    return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}invitacion.html?inv=${encodeURIComponent(code)}`;
}

// Para abrir WhatsApp a mano (el botón "WhatsApp" de una invitación pendiente).
function equipoNumeroWhatsApp(crudo) {
    let n = (crudo || '').replace(/\D/g, '').replace(/^0+/, '');
    if (!n) return '';
    if (!n.startsWith('54')) n = '54' + n;
    if (!n.startsWith('549')) n = '549' + n.slice(2);
    return n;
}

function equipoUrlWhatsApp(celular, nombre, code) {
    const primero = (nombre || '').split(' ')[0];
    const negocio = _equipo && _equipo.negocio ? _equipo.negocio : 'mi negocio';
    const texto = `Hola ${primero}! Te invito a usar EnvioBot Full con ${negocio}. Entrá con este link y elegí tu contraseña (vale 7 días): ${equipoLinkInvitacion(code)}`;
    return `https://wa.me/${equipoNumeroWhatsApp(celular)}?text=${encodeURIComponent(texto)}`;
}

async function equipoReenviarWhatsApp(id) {
    const d = await eqFetch(`/full/equipo/invitaciones/${id}/whatsapp`, 'POST', {});
    showToast(d.ok ? 'Invitación enviada por WhatsApp.' : (d.error || 'No se pudo enviar por WhatsApp.'), d.ok ? 'success' : 'error');
}

async function equipoCopiar(code) {
    try {
        await navigator.clipboard.writeText(equipoLinkInvitacion(code));
        showToast('Link copiado. Pasáselo a la persona.', 'success');
    } catch (e) {
        prompt('Copiá este link y pasáselo a la persona:', equipoLinkInvitacion(code));
    }
}

async function equipoEnviar(via) {
    const nombre = document.getElementById('eqNombre').value.trim();
    const celular = document.getElementById('eqCelular').value.trim();
    const email = document.getElementById('eqEmail').value.trim();
    if (!nombre) { showToast('Poné el nombre de la persona.', 'error'); return; }
    if (via === 'whatsapp' && !celular) { showToast('Para WhatsApp falta el celular.', 'error'); return; }
    if (via === 'email' && !email) { showToast('Para el email falta la dirección.', 'error'); return; }
    const rol = (document.querySelector('input[name=eqRol]:checked') || {}).value || 'operator';
    const cuentas = [...document.querySelectorAll('#eqCuentasInv input:checked')].map(i => ({ platform: i.dataset.p, external_id: i.dataset.e }));
    const d = await eqFetch('/full/equipo/invitaciones', 'POST', {
        nombre, rol, cuentas,
        celular: via === 'email' ? '' : celular,
        email: via === 'whatsapp' ? '' : email,
        enviar_whatsapp: via === 'whatsapp',
        enviar_email: via === 'email'
    });
    if (!d.ok) { showToast(d.error || 'No se pudo crear la invitación.', 'error'); return; }
    if (via === 'whatsapp') {
        const w = d.enviado && d.enviado.whatsapp;
        if (w && w.ok && !w.simulated) showToast(`Invitación enviada por WhatsApp a ${nombre}.`, 'success');
        else { await equipoCopiar(d.code); showToast('No se pudo mandar por WhatsApp. Copié el link para que se lo pases.', 'info'); }
    } else if (via === 'email') {
        if (d.enviado && d.enviado.email) showToast(`Invitación enviada a ${email}.`, 'success');
        else { await equipoCopiar(d.code); showToast('No se pudo mandar el email desde acá. Copié el link para que se lo pases.', 'info'); }
    } else {
        await equipoCopiar(d.code);
    }
    document.getElementById('equipoForm').innerHTML = '';
    await recargarEquipo();
}

// ── GESTIÓN DE EQUIPO Y COLABORADORES (FRAN / MIEMBROS) ───────────────
async function cargarMiembrosEquipo() {
    const tbody = document.getElementById('cfgTeamTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text2);">Cargando colaboradores...</td></tr>';

    const token = getToken();
    if (!token) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text2);">Iniciá sesión para ver tu equipo.</td></tr>';
        return;
    }

    try {
        const resp = await fetch(`${API_BASE}/full/team/members`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await resp.json();
        if (!data.ok || !Array.isArray(data.members)) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text2);">No hay colaboradores registrados todavía.</td></tr>';
            return;
        }

        // Renderizar usuarios satélite detectados en EnvioBot Pedidos
        const satSection = document.getElementById('cfgTeamSatellitesSection');
        const satList = document.getElementById('cfgTeamSatellitesList');
        if (satSection && satList) {
            if (data.satellites_pedidos && data.satellites_pedidos.length > 0) {
                satList.innerHTML = '';
                satSection.style.display = 'block';
                data.satellites_pedidos.forEach(s => {
                    const row = document.createElement('div');
                    row.style.cssText = 'display: flex; justify-content: space-between; align-items: center; background: var(--surf1); border: 1px solid var(--border); border-radius: 6px; padding: 9px 12px; font-size: 12.5px;';
                    row.innerHTML = `
                        <div>
                            <strong style="color: var(--text);">${s.full_name || 'Usuario Satélite'}</strong>
                            <span style="color: var(--text2); font-family: monospace; margin-left: 8px;">(${s.email})</span>
                            <span class="role-badge" style="margin-left: 6px; font-size: 10px; background: rgba(56, 189, 248, 0.15); color: var(--accent);">EnvioBot Pedidos</span>
                        </div>
                        <button type="button" class="btn btn-sm" style="background: var(--accent); color: #111; font-weight: 700; padding: 5px 12px; font-size: 11.5px;"
                                onclick="habilitarSateliteEnFull('${s.email}', '${s.full_name || ''}')">
                            Habilitar en Full
                        </button>
                    `;
                    satList.appendChild(row);
                });
            } else {
                satSection.style.display = 'none';
            }
        }

        if (data.members.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text2);">No tenés colaboradores en tu equipo aún. Podés habilitar a Fran arriba.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        data.members.forEach(m => {
            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid var(--border)';
            const fecha = m.created_at ? m.created_at.split(' ')[0] : '—';
            tr.innerHTML = `
                <td style="padding: 10px;">
                    <strong style="color: var(--text);">${m.full_name || 'Sin nombre'}</strong>
                </td>
                <td style="padding: 10px; font-family: monospace; color: var(--text2);">${m.email}</td>
                <td style="padding: 10px;">
                    <span class="role-badge role-deposito" style="font-size: 11px;">${m.employee_label || 'Colaborador'}</span>
                </td>
                <td style="padding: 10px; color: var(--text2); font-size: 12px;">${fecha}</td>
                <td style="padding: 10px; text-align: right;">
                    <button type="button" class="btn btn-secondary btn-sm" style="padding: 3px 8px; font-size: 11px; color: #ff6b6b;"
                            onclick="eliminarMiembroEquipo(${m.id}, '${m.full_name || m.email}')" title="Eliminar acceso">
                        Quitar
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        console.error("Error cargando equipo:", e);
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #ff6b6b;">Error de conexión con el servidor.</td></tr>';
    }
}

async function habilitarSateliteEnFull(email, name) {
    const token = getToken();
    if (!token) return;
    try {
        const resp = await fetch(`${API_BASE}/full/team/invite`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                full_name: name || 'Colaborador',
                email: email,
                password: ''
            })
        });
        const data = await resp.json();
        if (data.ok) {
            showToast(`${name || email} habilitado en Full con su contraseña de Pedidos.`, "success");
            cargarMiembrosEquipo();
        } else {
            showToast(data.error || "No se pudo habilitar al colaborador.", "error");
        }
    } catch (e) {
        console.error("Error habilitando satélite:", e);
        showToast("Error de conexión al habilitar satélite.", "error");
    }
}

async function invitarMiembroEquipo(e) {
    if (e && e.preventDefault) e.preventDefault();
    const nameEl = document.getElementById('newTeamName');
    const emailEl = document.getElementById('newTeamEmail');
    const passEl = document.getElementById('newTeamPassword');
    const resEl = document.getElementById('newTeamInviteResult');

    const name = nameEl ? nameEl.value.trim() : '';
    const email = emailEl ? emailEl.value.trim().toLowerCase() : '';
    const pass = passEl ? passEl.value.trim() : '';

    if (!email) {
        showToast("Ingresá el correo electrónico del colaborador a invitar.", "error");
        return;
    }

    const token = getToken();
    if (!token) {
        showToast("Iniciá sesión para invitar miembros a tu equipo.", "error");
        return;
    }

    try {
        const resp = await fetch(`${API_BASE}/full/team/invite`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                full_name: name || 'Colaborador',
                email: email,
                password: pass
            })
        });
        const data = await resp.json();
        if (!data.ok) {
            showToast(data.error || "No se pudo invitar al colaborador.", "error");
            return;
        }

        if (data.is_existing_user || data.uses_existing_password) {
            if (resEl) {
                resEl.style.display = 'block';
                resEl.innerHTML = `<strong>${data.member.full_name || email} ya es usuario de EnvioBot:</strong><br><span style="color: var(--text2);">Su acceso a Full quedó habilitado. <strong>Mantiene la misma contraseña que ya utiliza habitualmente en EnvioBot Pedidos.</strong></span>`;
            }
            showToast(`${data.member.full_name || email} habilitado con su clave habitual de Pedidos.`, "success");
        } else {
            const clave = data.initial_password || pass || '123456';
            if (resEl) {
                resEl.style.display = 'block';
                resEl.innerHTML = `<strong>Nuevo Colaborador Creado (${data.member.full_name || email}):</strong><br>Email: <code>${email}</code><br>Contraseña Inicial: <strong><code>${clave}</code></strong><br><small style="color: var(--text2);">Al ingresar por primera vez con esta clave temporal se le solicitará definir su contraseña personal.</small>`;
            }
            showToast(`Colaborador ${name || email} creado con éxito.`, "success");
        }
        
        if (nameEl) nameEl.value = '';
        if (emailEl) emailEl.value = '';
        if (passEl) passEl.value = '';

        cargarMiembrosEquipo();
    } catch (err) {
        console.error("Error invitando miembro:", err);
        showToast(`Error de red: ${err.message}`, "error");
    }
}

async function eliminarMiembroEquipo(memberId, memberName) {
    if (!(await confirmarConDeshacer(`Se revoca el acceso de ${memberName}.`))) {
        return;
    }
    const token = getToken();
    if (!token) return;
    try {
        const resp = await fetch(`${API_BASE}/full/team/members/${memberId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await resp.json();
        if (data.ok) {
            showToast(`Acceso de ${memberName} revocado correctamente.`, "info");
            cargarMiembrosEquipo();
        } else {
            showToast(data.error || "No se pudo remover al colaborador.", "error");
        }
    } catch (e) {
        console.error("Error eliminando miembro:", e);
        showToast(`Error al contactar al servidor: ${e.message}`, "error");
    }
}

// ── MANEJO DE CAMBIO DE CONTRASEÑA OBLIGATORIO PARA NUEVOS USUARIOS ──
function abrirModalChangePassword() {
    const m = document.getElementById('modalChangePassword');
    if (m) m.style.display = 'flex';
}

async function confirmarCambioContraseña() {
    const p1 = document.getElementById('changePwInput').value.trim();
    const p2 = document.getElementById('changePwConfirmInput').value.trim();
    const err = document.getElementById('changePwError');
    if (err) err.style.display = 'none';

    if (p1.length < 6) {
        if (err) { err.textContent = 'La nueva contraseña debe tener al menos 6 caracteres.'; err.style.display = 'block'; }
        return;
    }
    if (p1 === '123456') {
        if (err) { err.textContent = 'Debés ingresar una contraseña personal diferente a la clave inicial 123456.'; err.style.display = 'block'; }
        return;
    }
    if (p1 !== p2) {
        if (err) { err.textContent = 'Las contraseñas no coinciden.'; err.style.display = 'block'; }
        return;
    }

    const token = getToken();
    try {
        const resp = await fetch(`${API_BASE}/auth/change-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ new_password: p1 })
        });
        const d = await resp.json();
        if (d.ok) {
            const m = document.getElementById('modalChangePassword');
            if (m) m.style.display = 'none';
            showToast('Tu contraseña personal fue guardada exitosamente.', 'success');
        } else {
            if (err) { err.textContent = d.error || 'Error al actualizar contraseña.'; err.style.display = 'block'; }
        }
    } catch (e) {
        if (err) { err.textContent = e.message; err.style.display = 'block'; }
    }
}

async function renderizarConfiguracionMeLi() {
    const tbody = document.getElementById('cfgMeliAccountsTableBody');
    const countEl = document.getElementById('cfgMeliAccountsCount');
    const maxEl = document.getElementById('cfgMeliAccountsMax');
    const btnConnect = document.getElementById('btnConnectMeLiModal');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--text2);">Consultando cuentas de Mercado Libre...</td></tr>`;

    let accounts = (currentUser && currentUser.ml_accounts) ? currentUser.ml_accounts : [];
    let maxAllowed = (currentUser && currentUser.limits && currentUser.limits.max_ml_accounts) ? currentUser.limits.max_ml_accounts : 3;

    try {
        const token = getToken();
        if (token) {
            const res = await fetch(`${API_BASE}/full/ml/accounts`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.ok && data.accounts) {
                accounts = data.accounts;
                if (data.limits && data.limits.max_ml_accounts) {
                    maxAllowed = data.limits.max_ml_accounts;
                }
            }
        }
    } catch (e) {
        console.warn("Error consultando cuentas MeLi para config:", e);
    }

    if (countEl) countEl.textContent = accounts.length;
    if (maxEl) maxEl.textContent = maxAllowed;
    if (btnConnect) {
        btnConnect.disabled = accounts.length >= maxAllowed;
        if (accounts.length >= maxAllowed) {
            btnConnect.title = `Límite alcanzado (${maxAllowed} cuentas permitidas por tu plan).`;
        } else {
            btnConnect.title = "Vincular otra cuenta de Mercado Libre";
        }
    }

    if (accounts.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align: center; padding: 28px 14px; color: var(--text2);">
                    <div style="font-size: 13.5px; font-weight: 700; color: var(--text); margin-bottom: 6px;">No tenés cuentas de Mercado Libre vinculadas</div>
                    <div style="font-size: 12px; max-width: 440px; margin: 0 auto 14px auto; line-height: 1.5;">Para que EnvioBot Full monitoree tu stock en el depósito de Villa Celina y pronostique tus fechas de quiebre, vinculá tu tienda.</div>
                    <button type="button" onclick="iniciarConexionMeLi()" class="btn btn-sm" style="padding: 7px 18px; font-size: 12px; font-weight: 700;">Conectar Mercado Libre</button>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = '';
    accounts.forEach(acc => {
        const nickname = acc.ml_nickname || `Vendedor ${acc.ml_user_id}`;
        const isValid = acc.is_valid !== false && acc.is_active !== false && acc.is_active !== 0;
        const statusBadge = isValid 
            ? `<span class="badge badge-ok" style="font-size: 11px;">Conectada</span>`
            : `<span class="badge badge-warn" style="font-size: 11px;">Re-autorizar</span>`;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 28px; height: 28px; border-radius: 6px; background: var(--surf2); border: 1px solid var(--border); display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 11px; color: var(--accent);">
                        ML
                    </div>
                    <div>
                        <strong style="color: var(--text); font-size: 13.5px;">${nickname}</strong>
                        <div style="font-size: 11px; color: var(--text2);">Depósito Full (Villa Celina)</div>
                    </div>
                </div>
            </td>
            <td style="color: var(--text2); font-size: 12.5px; font-family: monospace;">${acc.ml_user_id}</td>
            <td style="text-align: center;">${statusBadge}</td>
            <td style="text-align: right;">
                <button type="button" onclick="desconectarCuentaMeLi(${acc.id}, '${nickname.replace(/'/g, "\\'")}')" 
                        class="btn btn-secondary btn-sm" 
                        style="color: var(--danger); border-color: rgba(255, 82, 82, 0.3); font-size: 11.5px; padding: 4px 10px;"
                        title="Desvincular esta cuenta de Mercado Libre">
                    Desconectar
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function desconectarCuentaMeLi(accId, nickname) {
    if (!(await confirmarConDeshacer(`Se desconecta la cuenta "${nickname}" de Mercado Libre y se quitan sus publicaciones.`, 8))) {
        return;
    }

    const token = getToken();
    try {
        const res = await fetch(`${API_BASE}/full/ml/accounts/${accId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.ok) {
            alert(`Cuenta "${nickname}" desvinculada exitosamente.`);
            await checkUserSession();
            await renderizarConfiguracionMeLi();
            await cargarDatos();
        } else {
            alert("Error al desvincular la cuenta: " + (data.error || "Ocurrió un error."));
        }
    } catch (err) {
        alert("Error de conexión al desvincular cuenta: " + err.message);
    }
}

// ── Gestión de Destinatarios de WhatsApp ───────────────────────────
function renderizarDestinatariosWA() {
    const tbody = document.getElementById('recipientsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const maxAllowed = maxDestinatariosWA || PLAN_LIMITS[currentPlanTier] || 2;
    const badgeTier = document.getElementById('waPlanBadge');
    if (badgeTier) badgeTier.textContent = `Plan ${currentPlanTier.toUpperCase()}`;
    const countUsedEl = document.getElementById('waCountUsed');
    if (countUsedEl) countUsedEl.textContent = recipientsData.length;
    const maxAllowedEl = document.getElementById('waMaxAllowed');
    if (maxAllowedEl) maxAllowedEl.textContent = maxAllowed;

    const limitMsg = document.getElementById('waLimitReachedMsg');
    const addBox = document.getElementById('addRecipientBox');
    const btnHorDueno = document.getElementById('btnCambiarHorarioDueno');
    if (btnHorDueno) {
        btnHorDueno.disabled = !puedeEditarDestinatarios;
        btnHorDueno.style.opacity = puedeEditarDestinatarios ? '1' : '.4';
        btnHorDueno.title = puedeEditarDestinatarios ? '' : 'Solo el Dueño / Gerencia puede cambiarlo';
    }
    const horDueno = document.getElementById('waHorarioDueno');
    if (horDueno) horDueno.textContent = resumenHorarioWA(horarioDuenoWA);

    if (recipientsData.length >= maxAllowed) {
        if (limitMsg) limitMsg.style.display = 'block';
        if (addBox) addBox.style.opacity = '0.5';
    } else {
        if (limitMsg) limitMsg.style.display = 'none';
        if (addBox) addBox.style.opacity = '1';
    }
    if (addBox && !puedeEditarDestinatarios) {
        addBox.style.opacity = '0.4';
        addBox.style.pointerEvents = 'none';
    } else if (addBox) {
        addBox.style.pointerEvents = '';
    }

    if (recipientsData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text2); padding: 15px;">No tenés números de WhatsApp configurados todavía.</td></tr>';
        return;
    }

    recipientsData.forEach(r => {
        const tr = document.createElement('tr');
        let roleBadgeClass = 'role-admin';
        let roleLabel = 'Dueño';
        if (r.role === 'deposito') { roleBadgeClass = 'role-deposito'; roleLabel = 'Depósito'; }
        if (r.role === 'flete') { roleBadgeClass = 'role-flete'; roleLabel = 'Fletero'; }

        const whName = r.warehouse_filter === 'all' ? 'Todos' : (WAREHOUSES[r.warehouse_filter]?.name || r.warehouse_filter);

        const isVerified = (r.is_verified === 1 || r.is_verified === true || r.is_verified === '1');
        // Ícono chico de contorno: tilde verde si está verificado, alerta ámbar si falta
        const verifBadge = isVerified
            ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -3px; margin-left: 6px;"><title>Número verificado</title><circle cx="12" cy="12" r="9"/><polyline points="8 12.5 11 15.5 16 9.5"/></svg>`
            : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f5a623" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -3px; margin-left: 6px;"><title>Falta verificar el número</title><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;

        const sinPermiso = 'Solo el Dueño / Gerencia puede cambiarlo';
        const bloq = puedeEditarDestinatarios ? '' : ` disabled title="${sinPermiso}"`;
        const estiloBtn = (extra) => `padding: 5px 12px; font-size: 12px;${puedeEditarDestinatarios ? '' : ' opacity: .4; cursor: not-allowed;'}${extra || ''}`;

        tr.innerHTML = `
            <td style="white-space: nowrap;">
                <strong>${r.name}</strong>${verifBadge}
            </td>
            <td style="font-family: monospace; color: var(--text); white-space: nowrap;">${r.phone}</td>
            <td><span class="role-badge ${roleBadgeClass}">${roleLabel}</span></td>
            <td style="color: var(--text2); font-size: 11px;">${whName}</td>
            <td style="font-size: 11px; color: var(--text2);">${resumenHorarioWA(r.schedule || horarioDuenoWA)}${r.schedule_custom ? '' : ' <span style="opacity:.7">(del dueño)</span>'}</td>
            <td style="font-size: 11px; color: var(--text2); max-width: 170px;">${escapeHtml(r.avisos_resumen || 'Todos')}</td>
            <td style="text-align: right;">
                <div style="display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; align-items: center; min-width: 260px;">
                    <button class="btn btn-secondary btn-sm" style="${estiloBtn()}"${avisosEditablesWA ? bloq : ' disabled title="Se habilita al aplicar la actualización de la base"'}
                            onclick="editarAvisosWA(${r.id})" title="${puedeEditarDestinatarios ? 'Elegir de qué avisos se entera' : sinPermiso}">Avisos</button>
                    <button class="btn btn-secondary btn-sm" style="${estiloBtn()}"${bloq}
                            onclick="editarHorarioWA(${r.id})" title="${puedeEditarDestinatarios ? 'Elegir los días y horas en que recibe avisos' : sinPermiso}">Horario</button>
                    ${invitarAppHabilitado ? (r.app_access === 'activo'
                        ? '<span style="font-size: 12px; color: var(--text2);">Ya usa la app</span>'
                        : `<button class="btn btn-secondary btn-sm" style="${estiloBtn()}"${bloq}
                            onclick="invitarAppWA(${r.id}, '${r.name}')" title="Le mandamos un link para ver el stock desde el celular">${r.app_access === 'invitado' ? 'Reenviar invitación' : 'Invitar a la app'}</button>`) : ''}
                    ${isVerified ? '' : `<button class="btn btn-primary btn-sm" style="${estiloBtn()}"${bloq}
                            onclick="reenviarVerificacionWA('${r.phone}', '${r.name}')" title="Reenviar el botón de verificación">Reenviar verificación</button>`}
                    <button class="btn btn-secondary btn-sm" style="${estiloBtn()}"${bloq}
                            onclick="probarDestinatarioWA('${r.phone}', '${r.name}')" title="Enviar WhatsApp de prueba">Probar</button>
                    <button class="btn btn-secondary btn-sm" style="${estiloBtn(' color: #ff6b6b;')}"${bloq}
                            onclick="eliminarDestinatarioWA(${r.id})" title="Eliminar número">Quitar</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

const DIAS_WA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function resumenHorarioWA(h) {
    const dias = String(h.dias || '').split(',').filter(x => x !== '').map(Number);
    let txt;
    if (dias.length === 7) txt = 'Todos los días';
    else if (dias.length > 1 && dias.every((d, i) => i === 0 || d === dias[i - 1] + 1)) txt = `${DIAS_WA[dias[0]]} a ${DIAS_WA[dias[dias.length - 1]]}`;
    else txt = dias.map(d => DIAS_WA[d]).join(', ');
    return `${txt}, ${h.desde} a ${h.hasta}`;
}

// id = null: horario base de la cuenta (dueño). Si no, el de ese destinatario.
function editarHorarioWA(id) {
    const rec = id === null ? null : recipientsData.find(x => x.id === id);
    const actual = rec ? (rec.schedule || horarioDuenoWA) : horarioDuenoWA;
    const dias = String(actual.dias).split(',').filter(x => x !== '');

    const viejo = document.getElementById('modalHorarioWA');
    if (viejo) viejo.remove();
    const m = document.createElement('div');
    m.id = 'modalHorarioWA';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML = `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:22px 24px;max-width:440px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.6);">
            <div style="font-size:15px;font-weight:700;margin-bottom:4px;">${rec ? 'Horario de ' + rec.name : 'Horario base de la cuenta'}</div>
            <div style="font-size:12px;color:var(--text2);margin-bottom:14px;">${rec ? 'Días y horas en que este número recibe avisos por WhatsApp.' : 'Lo usan todos los números que no tengan un horario propio.'}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
                ${DIAS_WA.map((d, i) => `<label style="display:flex;align-items:center;gap:4px;font-size:13px;padding:6px 10px;border:1px solid var(--border);border-radius:6px;cursor:pointer;"><input type="checkbox" class="hwa-dia" value="${i}" ${dias.includes(String(i)) ? 'checked' : ''}>${d}</label>`).join('')}
            </div>
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;font-size:13px;">
                Desde <input type="time" id="hwaDesde" value="${actual.desde}" class="filter-input" style="padding:6px 8px;">
                hasta <input type="time" id="hwaHasta" value="${actual.hasta}" class="filter-input" style="padding:6px 8px;">
            </div>
            <div id="hwaError" style="color:#ff7676;font-size:12px;min-height:16px;margin-bottom:8px;"></div>
            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                ${rec && rec.schedule_custom ? '<button type="button" class="btn btn-secondary btn-sm" id="hwaHeredar" style="margin-right:auto;">Usar el del dueño</button>' : ''}
                <button type="button" class="btn btn-secondary btn-sm" id="hwaCancelar">Cancelar</button>
                <button type="button" class="btn btn-sm" id="hwaGuardar" style="background:var(--accent);color:#111;font-weight:700;">Guardar</button>
            </div>
        </div>`;
    document.body.appendChild(m);

    const cerrar = () => m.remove();
    m.addEventListener('click', e => { if (e.target === m) cerrar(); });
    document.getElementById('hwaCancelar').onclick = cerrar;

    const enviar = async (cuerpo) => {
        const url = rec ? `${API_BASE}/full/recipients/${rec.id}/schedule` : `${API_BASE}/full/schedule/owner`;
        try {
            const resp = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify(cuerpo)
            });
            const data = await resp.json();
            if (!data.ok) { document.getElementById('hwaError').textContent = data.error || 'No se pudo guardar.'; return; }
            cerrar();
            await cargarDestinatariosBackend();
        } catch (e) {
            document.getElementById('hwaError').textContent = 'Error de conexión. Probá de nuevo.';
        }
    };
    document.getElementById('hwaGuardar').onclick = () => enviar({
        days: Array.from(m.querySelectorAll('.hwa-dia:checked')).map(x => Number(x.value)),
        from: document.getElementById('hwaDesde').value,
        to: document.getElementById('hwaHasta').value
    });
    const her = document.getElementById('hwaHeredar');
    if (her) her.onclick = () => enviar({ inherit: true });
}

// Mail donde Mercado Libre avisa de las colectas de esta cuenta (conexión directa en modo Solo Lectura).
function _renderBadgeColectaMail(connected, hasEmail) {
    const badge = document.getElementById('colectaMailBadge');
    if (!badge) return;
    if (connected) {
        badge.className = 'badge badge-ok';
        badge.textContent = 'Conectado (Solo Lectura)';
    } else if (hasEmail) {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Falta contraseña del mail';
    } else {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Sin conectar';
    }
}

async function cargarColectaMail() {
    const input = document.getElementById('colectaMailInput');
    const passInput = document.getElementById('colectaMailPassInput');
    if (!input || !getToken()) return;
    try {
        const resp = await fetch(`${API_BASE}/full/settings/colecta-mail`, { headers: { 'Authorization': `Bearer ${getToken()}` } });
        const data = await resp.json();
        if (!data.ok) return;
        input.value = (data.emails || '').split(',').join(', ');
        if (passInput) {
            passInput.value = data.has_password ? '••••••••' : '';
        }
        const editable = !!data.editable && puedeEditarDestinatarios;
        input.disabled = !editable;
        if (passInput) passInput.disabled = !editable;
        document.getElementById('btnGuardarColectaMail').disabled = !editable;
        _renderBadgeColectaMail(!!data.connected, !!data.emails);
        const est = document.getElementById('colectaMailEstado');
        if (!data.editable) {
            est.textContent = 'Se habilita al aplicar la actualización de la base.';
        } else if (data.connected) {
            est.style.color = '#22c55e';
            est.textContent = `Conectado en modo Solo Lectura (${data.imap_host || 'IMAP SSL'}). No tenés que configurar ningún reenvío.`;
        } else if (data.emails) {
            est.style.color = 'var(--text2)';
            est.textContent = 'Ingresá la contraseña de este mail y tocá "Conectar y Guardar" para que EnvioBot lo lea directo sin reenvíos.';
        } else {
            est.textContent = '';
        }
    } catch (e) { console.error('No se pudo leer el mail de colectas', e); }
}

async function guardarColectaMail() {
    const estado = document.getElementById('colectaMailEstado');
    const passInput = document.getElementById('colectaMailPassInput');
    const emailsVal = document.getElementById('colectaMailInput').value;
    const passVal = passInput ? passInput.value : '';
    estado.style.color = 'var(--text2)';
    estado.textContent = passVal && passVal !== '••••••••' ? 'Verificando conexión con tu servidor de correo (modo Solo Lectura)...' : 'Guardando...';
    try {
        const resp = await fetch(`${API_BASE}/full/settings/colecta-mail`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ emails: emailsVal, password: passVal })
        });
        const data = await resp.json();
        if (!data.ok) {
            estado.style.color = '#ff7676';
            estado.textContent = data.error || 'No se pudo conectar.';
            return;
        }
        document.getElementById('colectaMailInput').value = (data.emails || '').split(',').join(', ');
        if (passInput) passInput.value = data.has_password ? '••••••••' : '';
        _renderBadgeColectaMail(!!data.connected, !!data.emails);
        if (data.connected) {
            estado.style.color = '#22c55e';
            estado.textContent = `¡Listo! Conectado en modo Solo Lectura (${data.imap_host || 'IMAP SSL'}). No tenés que configurar ningún reenvío.`;
        } else if (data.emails) {
            estado.style.color = 'var(--text2)';
            estado.textContent = 'Mail guardado. Ingresá su contraseña para conectarlo directo sin reenvíos.';
        } else {
            estado.style.color = 'var(--text2)';
            estado.textContent = 'Desconectado.';
        }
    } catch (e) {
        estado.style.color = '#ff7676';
        estado.textContent = 'Error de conexión. Probá de nuevo.';
    }
}

let _colectaWATimer = null;

function _detenerPollColectaWA() {
    if (_colectaWATimer) {
        clearInterval(_colectaWATimer);
        _colectaWATimer = null;
    }
}

function _pintarEstadoColectaWA(data, mostrarQrSiHay) {
    const badge = document.getElementById('colectaWABadge');
    const btnVincular = document.getElementById('btnVincularColectaWA');
    const btnReconectar = document.getElementById('btnReconectarColectaWA');
    const btnDesvincular = document.getElementById('btnDesvincularColectaWA');
    const qrBox = document.getElementById('colectaWAQrBox');
    const qrInner = document.getElementById('colectaWAQrInner');
    const qrHint = document.getElementById('colectaWAQrHint');
    const estado = document.getElementById('colectaWAEstado');
    if (!badge) return;

    const status = (data && data.status) || 'close';
    const phone = (data && data.phone) ? `+${String(data.phone).replace(/^\+/, '')}` : '';

    if (status === 'open') {
        _detenerPollColectaWA();
        badge.className = 'badge badge-ok';
        badge.textContent = phone ? `Conectado (${phone})` : 'Conectado';
        if (btnVincular) btnVincular.style.display = 'none';
        if (btnReconectar) btnReconectar.style.display = puedeEditarDestinatarios ? 'inline-flex' : 'none';
        if (btnDesvincular) btnDesvincular.style.display = puedeEditarDestinatarios ? 'inline-flex' : 'none';
        if (qrBox) qrBox.style.display = 'none';
        if (estado) {
            estado.style.color = '#22c55e';
            estado.textContent = `Escuchando mensajes de Mercado Libre / Colecta en ${phone || 'el WhatsApp vinculado'} y reenviándolos al equipo.`;
        }
    } else if (status === 'connecting' && data && data.qr) {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Esperando escaneo de QR';
        if (btnVincular) btnVincular.style.display = 'none';
        if (btnReconectar) btnReconectar.style.display = puedeEditarDestinatarios ? 'inline-flex' : 'none';
        if (btnDesvincular) btnDesvincular.style.display = puedeEditarDestinatarios ? 'inline-flex' : 'none';
        if (qrBox) qrBox.style.display = 'block';
        if (qrInner) {
            qrInner.innerHTML = `<img src="${data.qr}" alt="Código QR de WhatsApp" style="width: 220px; height: 220px; display: block;">`;
        }
        if (qrHint) qrHint.textContent = 'El código QR se actualiza automáticamente hasta que lo escanees.';
        if (estado) estado.textContent = '';
    } else if (status === 'connecting' && mostrarQrSiHay) {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Generando QR...';
        if (qrBox) qrBox.style.display = 'block';
        if (qrInner) qrInner.innerHTML = '<span style="color:#111;font-size:12px;">Generando código QR...</span>';
    } else {
        badge.className = 'badge badge-warn';
        badge.textContent = 'Sin vincular';
        if (btnVincular) {
            btnVincular.style.display = 'inline-flex';
            btnVincular.disabled = !puedeEditarDestinatarios;
        }
        if (btnReconectar) btnReconectar.style.display = 'none';
        if (btnDesvincular) btnDesvincular.style.display = 'none';
        if (qrBox && !mostrarQrSiHay) qrBox.style.display = 'none';
        if (estado) {
            estado.style.color = 'var(--text2)';
            estado.textContent = '';
        }
    }
}

async function cargarColectaWA(mostrarQrSiHay) {
    if (!document.getElementById('cardColectaWA') || !getToken()) return;
    try {
        const resp = await fetch(`${API_BASE}/full/settings/colecta-wa`, {
            headers: { 'Authorization': `Bearer ${getToken()}` }
        });
        const data = await resp.json();
        _pintarEstadoColectaWA(data, mostrarQrSiHay);
    } catch (e) {
        console.error('No se pudo consultar el WhatsApp de colecta', e);
    }
}

async function conectarColectaWA(resetear) {
    if (!getToken()) return;
    const estado = document.getElementById('colectaWAEstado');
    const qrBox = document.getElementById('colectaWAQrBox');
    const qrInner = document.getElementById('colectaWAQrInner');
    if (qrBox) qrBox.style.display = 'block';
    if (qrInner) qrInner.innerHTML = '<span style="color:#111;font-size:12px;padding:20px;">Preparando código QR...</span>';
    if (estado) {
        estado.style.color = 'var(--text2)';
        estado.textContent = 'Solicitando código QR al servidor de WhatsApp...';
    }
    try {
        const resp = await fetch(`${API_BASE}/full/settings/colecta-wa/connect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ reset: !!resetear })
        });
        const data = await resp.json();
        _pintarEstadoColectaWA(data, true);
        _detenerPollColectaWA();
        let intentos = 0;
        _colectaWATimer = setInterval(async () => {
            intentos++;
            const modalAbierto = document.getElementById('modalConfig');
            if (intentos > 60 || (modalAbierto && modalAbierto.style.display === 'none')) {
                _detenerPollColectaWA();
                return;
            }
            await cargarColectaWA(true);
        }, 2500);
    } catch (e) {
        if (estado) {
            estado.style.color = '#ff7676';
            estado.textContent = 'Error de conexión al generar el QR.';
        }
    }
}

async function desconectarColectaWA() {
    if (!confirm('¿Querés desvincular este WhatsApp? Después podés volver a vincularlo o cambiar de teléfono escaneando un nuevo QR.')) return;
    _detenerPollColectaWA();
    const estado = document.getElementById('colectaWAEstado');
    if (estado) {
        estado.style.color = 'var(--text2)';
        estado.textContent = 'Desvinculando...';
    }
    try {
        const resp = await fetch(`${API_BASE}/full/settings/colecta-wa/logout`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${getToken()}` }
        });
        const data = await resp.json();
        _pintarEstadoColectaWA(data, false);
        if (estado) estado.textContent = 'WhatsApp desvinculado. Cuando quieras podés tocar "Vincular / Ver QR" para conectar de nuevo.';
    } catch (e) {
        if (estado) {
            estado.style.color = '#ff7676';
            estado.textContent = 'No se pudo desvincular. Probá de nuevo.';
        }
    }
}

// Menú de avisos: qué tipos de aviso recibe cada número de la agenda.
function editarAvisosWA(id) {
    const rec = recipientsData.find(x => x.id === id);
    if (!rec) return;
    const elegidos = new Set(rec.avisos_lista || tiposAvisoWA.map(t => t.clave));

    const viejo = document.getElementById('modalAvisosWA');
    if (viejo) viejo.remove();
    const m = document.createElement('div');
    m.id = 'modalAvisosWA';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML = `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:22px 24px;max-width:480px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.6);">
            <div style="font-size:15px;font-weight:700;margin-bottom:4px;">Avisos de ${escapeHtml(rec.name)}</div>
            <div style="font-size:12px;color:var(--text2);margin-bottom:14px;">Marcá de qué se entera este número por WhatsApp. Respeta su horario.</div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                ${tiposAvisoWA.map(t => `
                    <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--border);border-radius:8px;cursor:pointer;">
                        <input type="checkbox" class="awa-tipo" value="${escapeHtml(t.clave)}" ${elegidos.has(t.clave) ? 'checked' : ''} style="margin-top:3px;">
                        <span><b style="font-size:13.5px;">${escapeHtml(t.titulo)}</b><br><span style="font-size:12px;color:var(--text2);">${escapeHtml(t.descripcion)}</span></span>
                    </label>`).join('')}
            </div>
            <div id="awaError" style="color:#ff7676;font-size:12px;min-height:16px;margin-bottom:8px;"></div>
            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" id="awaTodos" style="margin-right:auto;">Marcar todos</button>
                <button type="button" class="btn btn-secondary btn-sm" id="awaCancelar">Cancelar</button>
                <button type="button" class="btn btn-sm" id="awaGuardar" style="background:var(--accent);color:#111;font-weight:700;">Guardar</button>
            </div>
        </div>`;
    document.body.appendChild(m);

    const cerrar = () => m.remove();
    m.addEventListener('click', e => { if (e.target === m) cerrar(); });
    document.getElementById('awaCancelar').onclick = cerrar;
    document.getElementById('awaTodos').onclick = () => m.querySelectorAll('.awa-tipo').forEach(c => { c.checked = true; });
    document.getElementById('awaGuardar').onclick = async () => {
        const tipos = Array.from(m.querySelectorAll('.awa-tipo:checked')).map(x => x.value);
        try {
            const resp = await fetch(`${API_BASE}/full/recipients/${rec.id}/avisos`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
                body: JSON.stringify(tipos.length === tiposAvisoWA.length ? { todos: true } : { tipos })
            });
            const data = await resp.json();
            if (!data.ok) { document.getElementById('awaError').textContent = data.error || 'No se pudo guardar.'; return; }
            cerrar();
            await cargarDestinatariosBackend();
        } catch (e) {
            document.getElementById('awaError').textContent = 'Error de conexión. Probá de nuevo.';
        }
    };
}

async function agregarDestinatarioWA() {
    const maxAllowed = maxDestinatariosWA || PLAN_LIMITS[currentPlanTier] || 2;
    if (recipientsData.length >= maxAllowed) {
        alert(`Alcanzaste el límite de ${maxAllowed} números de tu Plan ${currentPlanTier.toUpperCase()}.\n\nPara agregar más integrantes de tu equipo (depósito, fleteros), mejorá al Plan Enterprise.`);
        return;
    }

    const name = document.getElementById('newRecipName').value.trim();
    const phone = document.getElementById('newRecipPhone').value.trim();
    const role = document.getElementById('newRecipRole').value;
    const depot = document.getElementById('newRecipDepot').value;

    if (!name || !phone) {
        showToast("Completá el nombre y el celular (ej: +54 9 11 1234-5678).", "error");
        return;
    }

    const token = getToken();
    if (token) {
        try {
            const resp = await fetch(`${API_BASE}/full/recipients`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    name: name,
                    phone: phone,
                    role: role,
                    warehouse_filter: depot
                })
            });
            const data = await resp.json();
            if (!data.ok) {
                showToast(data.error || "No se pudo agregar el destinatario.", "error");
                return;
            }
            showToast(`${name} agregado. Le enviamos un WhatsApp con el botón para verificar el número.`, "success", 4500);
            await cargarDestinatariosBackend();
            document.getElementById('newRecipName').value = '';
            document.getElementById('newRecipPhone').value = '';
            return;
        } catch (e) {
            console.error("Error agregando destinatario en backend:", e);
        }
    }

    const nuevo = {
        id: Date.now(),
        name: name,
        phone: phone,
        role: role,
        warehouse_filter: depot,
        is_verified: 1
    };

    recipientsData.push(nuevo);
    document.getElementById('newRecipName').value = '';
    document.getElementById('newRecipPhone').value = '';

    renderizarDestinatariosWA();
    showToast(`Número de ${name} agregado.`, "success");
}

async function invitarAppWA(id, name) {
    try {
        const resp = await fetch(`${API_BASE}/full/recipients/${id}/invitar-app`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${getToken()}` }
        });
        const data = await resp.json();
        showToast(data.ok ? `Le mandamos la invitación a ${name} por WhatsApp.` : (data.error || 'No se pudo enviar la invitación.'), data.ok ? 'success' : 'error', 4000);
        if (data.ok) await cargarDestinatariosBackend();
    } catch (e) {
        showToast('No se pudo enviar la invitación.', 'error');
    }
}

async function reenviarVerificacionWA(phone, name) {
    try {
        const resp = await fetch(`${API_BASE}/full/verify/send-whatsapp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
            body: JSON.stringify({ phone, name })
        });
        const data = await resp.json();
        showToast(data.ok ? `Reenviamos el botón de verificación a ${phone}.` : (data.error || 'No se pudo reenviar.'), data.ok ? 'success' : 'error');
    } catch (e) {
        showToast('No se pudo reenviar la verificación.', 'error');
    }
}

async function eliminarDestinatarioWA(id) {
    if (await confirmarConDeshacer("Se quita este número de las alertas de WhatsApp.")) {
        const token = getToken();
        if (token) {
            try {
                await fetch(`${API_BASE}/full/recipients/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            } catch (e) {
                console.error("Error eliminando destinatario:", e);
            }
        }
        recipientsData = recipientsData.filter(x => x.id !== id);
        renderizarDestinatariosWA();
    }
}

async function probarDestinatarioWA(phone, name) {
    const token = getToken();
    if (token) {
        try {
            const resp = await fetch(`${API_BASE}/full/recipients/test-whatsapp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ phone: phone, name: name })
            });
            const data = await resp.json();
            if (data.ok) {
                showToast(`WhatsApp de prueba enviado a ${name} (${phone}).`, "success", 4000);
                return;
            } else {
                showToast(`No se pudo enviar el WhatsApp a ${phone}: ${data.error || 'revisá la conexión del gateway.'}`, 'error', 6000);
                return;
            }
        } catch (e) {
            console.error('Error probando WhatsApp:', e);
        }
    }
    // Fallback demo/local sin backend
    alert(`WhatsApp de prueba enviado con éxito a ${phone} (${name}):\n\n"Alarma EnvioBot Full\nHola ${name}, tenés publicaciones en fecha límite de reposición para Mercado Envíos Full. Se deben preparar las unidades para el camión de hoy."`);
}

async function probarEmailSaliente() {
    const emailInput = document.getElementById('cfgEmail');
    const email = emailInput ? emailInput.value.trim() : '';
    if (!email) {
        alert("Por favor indicá un correo destinatario para recibir la prueba.");
        if (emailInput) emailInput.focus();
        return;
    }

    const btn = document.getElementById('btnTestEmail');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Enviando...';
    }

    const token = getToken();
    if (token) {
        try {
            const resp = await fetch(`${API_BASE}/full/settings/test-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ email: email })
            });
            const data = await resp.json();
            if (data.ok) {
                alert(`Correo de prueba enviado con éxito a: ${email}\n\nDetalle del servidor:\n${data.detail?.subject || 'Reporte de prueba enviado'}`);
                return;
            } else {
                alert(`Error al enviar correo de prueba a ${email}:\n\n${data.error || data.detail?.error || 'Verifique la configuración SMTP de DonWeb en backend/.env'}`);
                return;
            }
        } catch (e) {
            console.error('Error probando email:', e);
            alert(`Error de conexión con el servidor: ${e.message}`);
            return;
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Probar Envío';
            }
        }
    }

    // Fallback demo/local sin backend
    setTimeout(() => {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Probar Envío';
        }
        alert(`[Modo Demo] Correo de prueba simulado hacia ${email}.\n\nRemitente configurado: alertas@enviobot.com.ar (DonWeb SMTP: smtp.donweb.com:465)`);
    }, 400);
}

async function forzarEvaluacionAlertas() {
    const token = getToken();
    if (!token) {
        alert("En modo demostración local. Para disparar alertas en vivo conectá tu backend.");
        return;
    }
    try {
        const resp = await fetch(`${API_BASE}/full/alerts/trigger-now`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await resp.json();
        if (data.ok) {
            alert(`Evaluación de alertas ejecutada:\n\n• Publicaciones evaluadas\n• WhatsApps enviados: ${data.data?.mensajes_whatsapp_enviados || 0}\n• Email enviado: ${data.data?.email_enviado ? 'Sí' : 'No'}`);
        } else {
            alert(`Error: ${data.error}`);
        }
    } catch (e) {
        alert(`Error conectando con el servidor: ${e.message}`);
    }
}

function mostrarInfoUpgrade() {
    alert("PLANES DE ALERTAS DE WHATSAPP MULTIUSUARIO:\n\n• Plan Pro: Hasta 2 números incluidos.\n• Plan Enterprise: Hasta 10 números ($14.900 ARS/mes adicionales o USD 15/mes).\n\nIdeal para notificar en simultáneo al dueño, encargados de depósito y choferes de flete.");
}

async function guardarConfiguracion(e) {
    e.preventDefault();
    const lt = parseInt(document.getElementById('cfgLeadTime').value, 10) || 5;
    const ss = parseInt(document.getElementById('cfgSafetyStock').value, 10) || 2;
    const email = document.getElementById('cfgEmail').value;

    const warehousesList = [];
    let generalTarget = 30;

    // Actualizar parámetros individuales de cada depósito
    Object.values(WAREHOUSES).forEach(wh => {
        const transitEl = document.getElementById(`cfgTransit_${wh.id}`);
        const targetEl = document.getElementById(`cfgTarget_${wh.id}`);
        if (transitEl && targetEl) {
            const newTransit = Math.max(1, parseInt(transitEl.value, 10) || wh.defaultTransit);
            const newTarget = Math.max(5, parseInt(targetEl.value, 10) || wh.defaultTarget);
            wh.defaultTransit = newTransit;
            wh.defaultTarget = newTarget;

            if (wh.id === currentWarehouse || wh.id === 'meli_full') {
                generalTarget = newTarget;
            }

            warehousesList.push({
                id: wh.dbId,
                code: wh.id,
                name: wh.name,
                city: wh.city,
                transit_days: newTransit,
                target_stock_days: newTarget
            });

            // Actualizar catálogo demo para este depósito
            BASE_ITEMS_CATALOG.forEach(it => {
                if (it.depots && it.depots[wh.id]) {
                    it.depots[wh.id].transit_days = newTransit;
                    it.depots[wh.id].target_days = newTarget;
                    it.depots[wh.id].buffer = ss;
                }
            });
        }
    });

    // Actualizar publicaciones del depósito activo actual
    const activeWh = WAREHOUSES[currentWarehouse] || WAREHOUSES.meli_full;
    itemsData.forEach(it => {
        it.lead_time_days = lt;
        it.transit_delay_days = activeWh.defaultTransit;
        it.target_stock_days = activeWh.defaultTarget;
        it.buffer_days = ss;
    });

    poblarSelectoresDepositos();
    recalcularTodo();

    // Branding y Co-Branding
    const brandEnabled = document.getElementById('cfgBrandEnabled')?.checked || false;
    const brandName = document.getElementById('cfgBrandName')?.value.trim() || '';
    const brandLogoUrl = window.currentBrandLogoDataUrl || document.getElementById('cfgBrandLogoPreviewImg')?.src || '';
    const brandColor = document.getElementById('cfgBrandPrimaryColor')?.value || '#f5a623';
    const brandShowPowered = true;

    const brandingPayload = {
        brand_enabled: brandEnabled,
        brand_name: brandName,
        brand_logo_url: brandLogoUrl,
        brand_primary_color: brandColor,
        brand_show_powered_by: true
    };
    window.currentBranding = brandingPayload;
    localStorage.setItem('enviobot_client_branding', JSON.stringify(brandingPayload));
    aplicarBrandingUI(brandingPayload);

    const token = getToken();
    if (token) {
        try {
            const syncFreq = parseInt(document.getElementById('cfgSyncFrequency')?.value, 10) || 4;
            await fetch(`${API_BASE}/full/settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    default_lead_time_days: lt,
                    default_safety_stock_days: ss,
                    target_coverage_days: generalTarget,
                    sync_frequency_hours: syncFreq,
                    alert_email: email,
                    warehouses: warehousesList,
                    brand_enabled: brandEnabled,
                    brand_name: brandName,
                    brand_logo_url: brandLogoUrl,
                    brand_primary_color: brandColor,
                    brand_show_powered_by: brandShowPowered
                })
            });
        } catch (err) {
            console.error("Error guardando settings:", err);
        }
    }

    cerrarConfiguracion();
    showToast("Configuración guardada correctamente en tu cuenta.", "success");
}

// ── MODAL: Alta de Nuevo Depósito ─────────────────────────────────
function abrirModalNuevoDeposito() {
    const modal = document.getElementById('depotModal');
    if (modal) {
        modal.style.display = 'flex';
        const nameInput = document.getElementById('newDepotName');
        if (nameInput) nameInput.focus();
    }
}

function cerrarModalNuevoDeposito() {
    const modal = document.getElementById('depotModal');
    if (modal) modal.style.display = 'none';
}

function guardarNuevoDeposito(e) {
    e.preventDefault();
    const name = document.getElementById('newDepotName').value.trim();
    const city = document.getElementById('newDepotCity').value.trim();
    const transit = parseInt(document.getElementById('newDepotTransit').value, 10) || 3;
    const target = parseInt(document.getElementById('newDepotTarget').value, 10) || 25;

    if (!name || !city) {
        alert("Por favor completá el nombre y la ciudad del depósito.");
        return;
    }

    const depotId = 'depot_' + Date.now();
    WAREHOUSES[depotId] = {
        id: depotId,
        name: name,
        city: city,
        defaultTransit: transit,
        defaultTarget: target
    };

    // Agregar al selector principal de depósitos
    const select = document.getElementById('activeWarehouseSelect');
    if (select) {
        const option = document.createElement('option');
        option.value = depotId;
        option.textContent = name;
        select.appendChild(option);
        select.value = depotId;
    }

    // Agregar al selector del modal de WhatsApp
    const recipSelect = document.getElementById('newRecipDepot');
    if (recipSelect) {
        const opt = document.createElement('option');
        opt.value = depotId;
        opt.textContent = `Solo ${name}`;
        recipSelect.appendChild(opt);
    }

    // Inicializar stocks demo para el nuevo depósito
    BASE_ITEMS_CATALOG.forEach(it => {
        if (!it.depots[depotId]) {
            it.depots[depotId] = {
                stock: Math.floor(Math.random() * 20),
                transit_days: transit,
                target_days: target,
                buffer: 2,
                vpd: Math.round((Math.random() * 3 + 0.5) * 10) / 10
            };
        }
    });

    // Guardar en backend si hay sesión activa
    const token = getToken();
    if (token) {
        fetch(`${API_BASE}/full/warehouses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({
                code: depotId,
                name: name,
                city: city,
                transit_days: transit,
                target_stock_days: target
            })
        }).catch(err => console.error("Error guardando nuevo depósito:", err));
    }

    // Limpiar formulario y cerrar modal
    document.getElementById('newDepotName').value = '';
    document.getElementById('newDepotCity').value = '';
    cerrarModalNuevoDeposito();

    // Cambiar inmediatamente al nuevo depósito creado
    cambiarDeposito(depotId);
    showToast(`Depósito "${name}" agregado con éxito.`, "success");
}

// ── Manejo de Autenticación Rápida (Estilo Enviobot Pedidos) ─────────
function abrirModalAuth(tab = 'login') {
    cambiarAuthTab(tab);
    const modal = document.getElementById('modalAuth');
    if (modal) modal.style.display = 'flex';
}

function cerrarModalAuth() {
    const modal = document.getElementById('modalAuth');
    if (modal) modal.style.display = 'none';
}

function cambiarAuthTab(tab) {
    currentAuthTab = tab;
    const tabLogin = document.getElementById('tabAuthLogin');
    const tabReg = document.getElementById('tabAuthRegister');
    const nameGroup = document.getElementById('authNameGroup');
    const btnSubmit = document.getElementById('btnAuthSubmit');
    const errBox = document.getElementById('authErrorMsg');
    if (errBox) errBox.style.display = 'none';

    if (tab === 'login') {
        if (tabLogin) tabLogin.classList.add('active');
        if (tabReg) tabReg.classList.remove('active');
        if (nameGroup) nameGroup.style.display = 'none';
        if (btnSubmit) btnSubmit.textContent = 'Ingresar';
    } else {
        if (tabReg) tabReg.classList.add('active');
        if (tabLogin) tabLogin.classList.remove('active');
        if (nameGroup) nameGroup.style.display = 'flex';
        if (btnSubmit) btnSubmit.textContent = 'Crear Cuenta (30d gratis)';
    }
}

async function handleAuthSubmit(e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value.trim();
    const name = document.getElementById('authName') ? document.getElementById('authName').value.trim() : '';
    const errBox = document.getElementById('authErrorMsg');
    const btnSubmit = document.getElementById('btnAuthSubmit');

    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Procesando...';
    if (errBox) errBox.style.display = 'none';

    try {
        const endpoint = currentAuthTab === 'login' ? `${API_BASE}/full/auth/login` : `${API_BASE}/full/auth/register`;
        const payload = currentAuthTab === 'login' ? { email, password } : { email, password, full_name: name };

        let res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        // Fallback a ruta estándar si no estuviera prefijada
        if (res.status === 404) {
            const fallbackEndpoint = currentAuthTab === 'login' ? `${API_BASE}/auth/login` : `${API_BASE}/auth/register`;
            res = await fetch(fallbackEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }

        const data = await res.json();
        if (!data.ok) {
            throw new Error(data.error || 'Ocurrió un error al autenticar.');
        }

        // Guardar token en localStorage
        localStorage.setItem('enviobot_full_token', data.token);
        localStorage.setItem('token', data.token);
        cerrarModalAuth();

        if (data.existing_user_linked) {
            showToast(data.message || 'Detectamos tu cuenta de EnvioBot Pedidos. Se habilitó EnvioBot Full con tu contraseña habitual.', 'success');
        }

        // Si se le exige cambio de contraseña al nuevo colaborador que ingresó con clave inicial
        if (data.must_change_password || (data.user && data.user.must_change_password)) {
            abrirModalChangePassword();
        }

        // Si es un usuario existente pero NO tiene suscripción a EnvioBot Full:
        if (data.user && data.user.has_full_access === false) {
            currentUser = data.user;
            actualizarBadgePlan(data.user);
            if (data.user.can_start_trial) {
                abrirModalActivarFull(data.user);
            } else {
                abrirModalSuscripcionVencida(data.user);
            }
            return;
        }

        if (data.requires_ml_connect || (data.user && (!data.user.ml_accounts || data.user.ml_accounts.length === 0))) {
            abrirOnboardingMeLi();
        }

        await checkUserSession();
        cargarDatos();

    } catch (err) {
        if (errBox) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
            errBox.style.lineHeight = '1.45';
        } else {
            showToast(err.message, 'error');
        }
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = currentAuthTab === 'login' ? 'Ingresar' : 'Crear Cuenta (30d gratis)';
    }
}

// ── Manejo de Login / Registro Directo en la Pantalla Principal ───
let currentMainAuthTab = 'login';

function cambiarAuthMain(tab) {
    currentMainAuthTab = tab;
    const tabLogin = document.getElementById('tabMainLogin');
    const tabReg = document.getElementById('tabMainRegister');
    const nameGroup = document.getElementById('mainNameGroup');
    const btnSubmit = document.getElementById('btnMainAuthSubmit');
    const toggleText = document.getElementById('mainAuthToggleText');
    const toggleLink = document.getElementById('mainAuthToggleLink');
    const errBox = document.getElementById('mainAuthErrorMsg');
    if (errBox) errBox.style.display = 'none';

    if (tab === 'login') {
        if (tabLogin) {
            tabLogin.style.color = 'var(--accent)';
            tabLogin.style.fontWeight = '700';
            tabLogin.style.borderBottom = '2px solid var(--accent)';
        }
        if (tabReg) {
            tabReg.style.color = 'var(--text2)';
            tabReg.style.fontWeight = '600';
            tabReg.style.borderBottom = 'none';
        }
        if (nameGroup) nameGroup.style.display = 'none';
        if (btnSubmit) btnSubmit.textContent = 'Ingresar a EnvioBot Full';
        if (toggleText) toggleText.textContent = '¿No tenés cuenta todavía?';
        if (toggleLink) toggleLink.textContent = 'Crear cuenta (30 días gratis)';
    } else {
        if (tabReg) {
            tabReg.style.color = 'var(--accent)';
            tabReg.style.fontWeight = '700';
            tabReg.style.borderBottom = '2px solid var(--accent)';
        }
        if (tabLogin) {
            tabLogin.style.color = 'var(--text2)';
            tabLogin.style.fontWeight = '600';
            tabLogin.style.borderBottom = 'none';
        }
        if (nameGroup) nameGroup.style.display = 'block';
        if (btnSubmit) btnSubmit.textContent = 'Crear cuenta (30 días de prueba gratis)';
        if (toggleText) toggleText.textContent = '¿Ya tenés una cuenta registrada?';
        if (toggleLink) toggleLink.textContent = 'Iniciar sesión aquí';
    }
}

function toggleMainAuthMode(e) {
    if (e) e.preventDefault();
    cambiarAuthMain(currentMainAuthTab === 'login' ? 'register' : 'login');
}

async function handleMainAuthSubmit(e) {
    e.preventDefault();
    const email = document.getElementById('mainAuthEmail').value.trim();
    const password = document.getElementById('mainAuthPassword').value.trim();
    const name = document.getElementById('mainAuthName') ? document.getElementById('mainAuthName').value.trim() : '';
    const errBox = document.getElementById('mainAuthErrorMsg');
    const btnSubmit = document.getElementById('btnMainAuthSubmit');

    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Procesando...';
    if (errBox) errBox.style.display = 'none';

    try {
        const endpoint = currentMainAuthTab === 'login' ? `${API_BASE}/full/auth/login` : `${API_BASE}/full/auth/register`;
        const payload = currentMainAuthTab === 'login' ? { email, password } : { email, password, full_name: name };

        let res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.status === 404) {
            const fallbackEndpoint = currentMainAuthTab === 'login' ? `${API_BASE}/auth/login` : `${API_BASE}/auth/register`;
            res = await fetch(fallbackEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        }

        const data = await res.json();
        if (!data.ok) {
            throw new Error(data.error || 'Ocurrió un error al autenticar.');
        }

        localStorage.setItem('enviobot_full_token', data.token);
        localStorage.setItem('token', data.token);

        if (data.existing_user_linked) {
            alert(data.message || 'Detectamos tu cuenta de EnvioBot Pedidos. Se habilitó EnvioBot Full con tu contraseña habitual.');
        }

        if (data.user && data.user.has_full_access === false) {
            currentUser = data.user;
            actualizarBadgePlan(data.user);
            if (data.user.can_start_trial) {
                abrirModalActivarFull(data.user);
            } else {
                abrirModalSuscripcionVencida(data.user);
            }
            return;
        }

        if (data.requires_ml_connect || (data.user && (!data.user.ml_accounts || data.user.ml_accounts.length === 0))) {
            abrirOnboardingMeLi();
        }

        await checkUserSession();
        cargarDatos();

    } catch (err) {
        if (errBox) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
        } else {
            alert(err.message);
        }
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = currentMainAuthTab === 'login' ? 'Ingresar a EnvioBot Full' : 'Crear cuenta (30 días de prueba gratis)';
    }
}

function entrarModoDemo(e) {
    if (e) e.preventDefault();
    cerrarModalAuth();
    // Renderizar demo
    cargarDatos();
}

function cerrarSesion() {
    localStorage.removeItem('enviobot_full_token');
    localStorage.removeItem('token');
    location.reload();
}

// ── Onboarding y Conexión de MercadoLibre ───────────────────────────
function abrirOnboardingMeLi() {
    const modal = document.getElementById('modalOnboardingMeLi');
    if (modal) modal.style.display = 'flex';
}

function cerrarOnboardingMeLi() {
    const modal = document.getElementById('modalOnboardingMeLi');
    if (modal) modal.style.display = 'none';
}

async function iniciarConexionMeLi() {
    const token = getToken();
    let headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
        let res = await fetch(`${API_BASE}/full/ml/auth/login`, { headers });
        if (res.status === 404) {
            res = await fetch(`${API_BASE}/ml/auth/login`, { headers });
        }

        const data = await res.json();
        if (data.ok && data.auth_url) {
            // Redirige en la misma ventana oficial de MeLi para evitar bloqueo de pop-ups
            window.location.href = data.auth_url;
        } else {
            alert(data.error || 'No se pudo iniciar la conexión con MercadoLibre.');
        }
    } catch (err) {
        alert('Error conectando con MercadoLibre: ' + err.message);
    }
}

// ── Manejo de Cuentas MeLi y Plan ──────────────────────────────────
function renderMeLiAccounts(accounts) {
    const select = document.getElementById('mlAccountSelect');
    const btnConnect = document.getElementById('btnConnectMeLiHeader');
    const sidebarAcc = document.getElementById('sidebarAccountName');
    const sidebarStatus = document.getElementById('sidebarConnStatusBadge');
    const headerAcc = document.getElementById('headerMeliAccount');
    const headerDot = document.getElementById('headerMeliDot');

    let accountDisplay = 'Sin vincular';
    let isConnected = false;

    if (accounts && accounts.length > 0) {
        isConnected = true;
        if (currentAccount && currentAccount !== 'all') {
            const found = accounts.find(a => String(a.id) === String(currentAccount));
            accountDisplay = found ? (found.ml_nickname || found.ml_user_id) : (accounts[0].ml_nickname || accounts[0].ml_user_id);
        } else if (accounts.length === 1) {
            accountDisplay = accounts[0].ml_nickname || accounts[0].ml_user_id;
        } else {
            accountDisplay = accounts.map(a => a.ml_nickname || a.ml_user_id).join(', ');
        }
    }

    // Actualizar estado en Encabezado
    if (headerAcc) {
        headerAcc.textContent = accountDisplay;
    }
    if (headerDot) {
        headerDot.style.background = isConnected ? '#4CAF50' : 'var(--text2)';
    }

    // Selector de cuentas múltiples
    if (select) {
        select.innerHTML = '<option value="all">Todas las cuentas</option>';
        if (accounts && accounts.length > 1) {
            accounts.forEach(acc => {
                const opt = document.createElement('option');
                opt.value = acc.id;
                opt.textContent = acc.ml_nickname || acc.ml_user_id;
                if (String(currentAccount) === String(acc.id)) opt.selected = true;
                select.appendChild(opt);
            });
            select.style.display = 'inline-block';
        } else {
            select.style.display = 'none';
        }
        if (btnConnect) btnConnect.style.display = 'inline-block';
    }

    // Compatibilidad si existiera sidebar
    if (sidebarAcc) {
        sidebarAcc.textContent = accountDisplay;
        if (sidebarStatus) {
            sidebarStatus.className = isConnected ? 'badge badge-ok' : 'badge badge-warn';
            sidebarStatus.textContent = isConnected ? 'Activo' : 'Sin vincular';
        }
    }
}

function cambiarCuentaMeLi(accId) {
    currentAccount = accId;
    if (currentUser && currentUser.ml_accounts) {
        renderMeLiAccounts(currentUser.ml_accounts);
    }
    cargarDatos();
}

function actualizarBadgePlan(planInfo) {
    currentPlanInfo = planInfo;
    const badge = document.getElementById('planBadge');
    if (!badge || !planInfo) return;
    badge.style.display = 'inline-flex';

    if (planInfo.has_full_access === false) {
        if (planInfo.can_start_trial) {
            badge.className = 'plan-badge trial';
            badge.textContent = 'Activar 30d gratis';
            badge.onclick = () => abrirModalActivarFull(currentUser);
        } else {
            badge.className = 'plan-badge';
            badge.textContent = 'Requiere suscripción';
            badge.onclick = () => abrirModalSuscripcionVencida(currentUser);
        }
        return;
    }

    badge.onclick = () => abrirModalPlan();
    if (planInfo.plan_tier === 'trial' || planInfo.plan === 'trial') {
        const days = planInfo.trial_days_left !== undefined ? planInfo.trial_days_left : (planInfo.days_left !== undefined ? planInfo.days_left : 30);
        badge.className = 'plan-badge trial';
        badge.textContent = `Prueba (${days}d restantes)`;
    } else {
        const planName = planInfo.plan_name || planInfo.plan_tier || planInfo.plan || 'Activo';
        badge.className = 'plan-badge';
        badge.textContent = `Plan ${planName}`;
    }
}

function abrirModalActivarFull(user) {
    const modal = document.getElementById('modalActivateFull');
    const title = document.getElementById('activateFullTitle');
    const msg = document.getElementById('activateFullMsg');
    const actionArea = document.getElementById('activateFullActionArea');
    if (!modal) return;

    if (title) title.textContent = '¡Bienvenido a EnvioBot Full!';
    if (msg) {
        const nombre = (user && (user.full_name || user.email)) ? `Hola <strong>${user.full_name || user.email}</strong>: ` : '';
        msg.innerHTML = `${nombre}Detectamos tu cuenta de EnvioBot. Para comenzar a monitorear el stock de tus depósitos y evitar quiebres, activá tus <strong>30 días de prueba gratuita</strong>.`;
    }
    if (actionArea) {
        actionArea.innerHTML = `
            <button id="btnStartTrialFull" onclick="activarPruebaFull()" class="btn btn-block" style="padding: 13px; font-size: 14px; font-weight: 700; background: var(--accent); color: #111; justify-content: center; cursor: pointer;">
                Activar 30 días de prueba gratis
            </button>
        `;
    }
    modal.style.display = 'flex';
}

function abrirModalSuscripcionVencida(user) {
    const modal = document.getElementById('modalActivateFull');
    const title = document.getElementById('activateFullTitle');
    const msg = document.getElementById('activateFullMsg');
    const actionArea = document.getElementById('activateFullActionArea');
    if (!modal) return;

    if (title) title.textContent = 'Tu período de prueba de 30 días ha finalizado';
    if (msg) {
        msg.innerHTML = `Completaste tus 30 días de prueba gratuita en EnvioBot Full.<br><br>Para continuar monitoreando tu inventario Full y evitar que tus publicaciones quiebren stock, activá tu suscripción o registrá tu cuenta definitiva en <strong>admin.enviobot.com.ar</strong>.<br><br><span style="color: #ff7676; font-size: 12.5px; font-weight: 600;">Atención: Si no activás tu suscripción, los datos temporales de la prueba serán eliminados para liberar espacio.</span>`;
    }
    if (actionArea) {
        actionArea.innerHTML = `
            <a href="https://wa.me/5491155550000?text=Hola,%20finalizo%20mi%20prueba%20de%2030%20dias%20de%20EnvioBot%20Full%20y%20quiero%20suscribirme" target="_blank" class="btn btn-block" style="padding: 13px; font-size: 14px; font-weight: 700; background: var(--accent); color: #111; justify-content: center; text-decoration: none;">
                Suscribirme y Activar Plan
            </a>
            <button onclick="abrirModalAuth('register')" class="btn btn-secondary btn-block" style="margin-top: 8px; font-size: 13px;">
                Registrar cuenta definitiva
            </button>
        `;
    }
    modal.style.display = 'flex';
}

function cerrarModalActivarFull() {
    const modal = document.getElementById('modalActivateFull');
    if (modal) modal.style.display = 'none';
}

async function activarPruebaFull() {
    const token = getToken();
    const btn = document.getElementById('btnStartTrialFull');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Activando tus 30 días...';
    }

    try {
        let res = await fetch(`${API_BASE}/full/auth/activate-trial`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        if (res.status === 404) {
            res = await fetch(`${API_BASE}/auth/activate-trial`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
        }
        const data = await res.json();
        if (data.ok) {
            cerrarModalActivarFull();
            await checkUserSession();
            // Abrir inmediatamente la conexión con Mercado Libre
            abrirOnboardingMeLi();
        } else {
            alert(data.error || 'No se pudo activar el período de prueba.');
        }
    } catch (e) {
        alert('Error activando prueba: ' + e.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Activar 30 días de prueba gratis';
        }
    }
}

function abrirModalPlan() {
    const modal = document.getElementById('modalPlan');
    const details = document.getElementById('planModalDetails');
    if (!modal || !details) return;

    const p = currentPlanInfo || { plan_tier: 'trial', plan_name: 'Prueba Gratis (30 días)', trial_days_left: 30 };
    details.innerHTML = `
        <div style="background: var(--surf2); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 14px;">
            <div style="font-size: 11px; text-transform: uppercase; font-weight: 800; color: var(--accent); letter-spacing: 0.5px;">Tu Plan Activo</div>
            <div style="font-size: 18px; font-weight: 800; margin-top: 4px; color: var(--text);">${p.plan_name || p.plan_tier.toUpperCase()}</div>
            <div style="font-size: 12.5px; color: var(--text2); margin-top: 4px;">
                ${p.plan_tier === 'trial' ? `Tenés <strong>${p.trial_days_left || 0} días restantes</strong> de prueba completa sin cargo.` : 'Suscripción activa.'}
            </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px;">
            <div style="background: var(--surf2); padding: 12px; border-radius: 6px; border: 1px solid var(--border);">
                <div style="font-size: 11px; color: var(--text2); font-weight: 700;">Cuentas MeLi permitidas</div>
                <div style="font-size: 16px; font-weight: 800; color: var(--text); margin-top: 2px;">${p.limits ? p.limits.max_ml_accounts : 1}</div>
            </div>
            <div style="background: var(--surf2); padding: 12px; border-radius: 6px; border: 1px solid var(--border);">
                <div style="font-size: 11px; color: var(--text2); font-weight: 700;">Alertas WhatsApp / Equipo</div>
                <div style="font-size: 16px; font-weight: 800; color: var(--text); margin-top: 2px;">${p.limits ? p.limits.max_recipients : 2}</div>
            </div>
        </div>
        <div style="font-size: 12px; color: var(--text2); line-height: 1.5;">
            Los planes se configuran de forma centralizada para tu empresa desde <strong>admin.enviobot.com.ar</strong>.
        </div>
    `;
    modal.style.display = 'flex';
}

function cerrarModalPlan() {
    const modal = document.getElementById('modalPlan');
    if (modal) modal.style.display = 'none';
}

function mostrarInfoUpgrade() {
    abrirModalPlan();
}

// ── Chequeo de Sesión al Arrancar y Manejo de Vistas ───────────────
async function checkUserSession() {
    const token = getToken();
    const userEmailEl = document.getElementById('userEmailText');
    const btnLogout = document.getElementById('btnLogoutBtn');
    const btnLoginHeader = document.getElementById('btnLoginHeader');
    const planBadge = document.getElementById('planBadge');
    const mlAccountSelect = document.getElementById('mlAccountSelect');
    const btnConnectHeader = document.getElementById('btnConnectMeLiHeader');
    const btnAdmin = document.getElementById('btnAdminClientesTop');
    const viewWelcome = document.getElementById('viewOnboardingWelcome');
    const viewDash = document.getElementById('viewMainDashboard');

    if (!token) {
        // MOSTRAR DIRECTAMENTE EL FORMULARIO DE LOGIN
        if (viewWelcome) viewWelcome.style.display = 'flex';
        if (viewDash) viewDash.style.display = 'none';

        if (userEmailEl) userEmailEl.textContent = 'Iniciar sesión';
        if (btnLogout) btnLogout.style.display = 'none';
        if (btnLoginHeader) btnLoginHeader.style.display = 'none';
        if (btnConnectHeader) btnConnectHeader.style.display = 'none';
        if (btnAdmin) btnAdmin.style.display = 'none';
        if (planBadge) planBadge.style.display = 'none';
        if (mlAccountSelect) mlAccountSelect.style.display = 'none';
        return false;
    }

    try {
        let res = await fetch(`${API_BASE}/full/auth/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.status === 404) {
            res = await fetch(`${API_BASE}/auth/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
        }

        if (res.status === 401) {
            localStorage.removeItem('enviobot_full_token');
            if (viewWelcome) viewWelcome.style.display = 'flex';
            if (viewDash) viewDash.style.display = 'none';
            if (userEmailEl) userEmailEl.textContent = 'Iniciar sesión';
            if (btnLoginHeader) btnLoginHeader.style.display = 'none';
            if (btnLogout) btnLogout.style.display = 'none';
            if (btnAdmin) btnAdmin.style.display = 'none';
            return false;
        }

        const data = await res.json();
        if (data.ok && data.user) {
            currentUser = data.user;
            if (userEmailEl) userEmailEl.textContent = data.user.email || data.user.full_name;
            if (btnLogout) btnLogout.style.display = 'inline-flex';
            if (btnLoginHeader) btnLoginHeader.style.display = 'none';

            // Visibilidad de Administración para Guillermo
            const isAdmin = Boolean(
                data.user.is_admin ||
                (data.user.email && (
                    data.user.email.toLowerCase() === 'guillermo.jaeger@gmail.com' ||
                    data.user.email.toLowerCase() === 'admin@enviobot.com.ar'
                ))
            );
            if (btnAdmin) btnAdmin.style.display = isAdmin ? 'inline-flex' : 'none';

            actualizarBadgePlan(data.user);
            renderMeLiAccounts(data.user.ml_accounts);

            // Si venció el plazo de 30 días:
            if (data.user.has_full_access === false) {
                abrirModalSuscripcionVencida(data.user);
                return false;
            }

            // Usuario con sesión iniciada: ocultar pantalla de login y mostrar dashboard
            if (viewWelcome) viewWelcome.style.display = 'none';
            if (viewDash) viewDash.style.display = 'block';

            const trialBanner = document.getElementById('trialWelcomeBanner');
            if (!data.user.ml_accounts || data.user.ml_accounts.length === 0) {
                if (trialBanner) trialBanner.style.display = 'flex';
                if (btnConnectHeader) btnConnectHeader.style.display = 'inline-flex';
            } else {
                if (trialBanner) trialBanner.style.display = 'none';
                if (btnConnectHeader) btnConnectHeader.style.display = 'inline-flex';
                // Solo mostrar wizard si es un usuario virgen sin correo y sin wizard previo
                const wizCompleted = localStorage.getItem('enviobot_wizard_completed_' + currentUser.id) || localStorage.getItem('enviobot_wizard_completed');
                if (!wizCompleted && (!currentUser.email || currentUser.email.includes('meli_')) && currentUser.id !== 45) {
                    abrirWizardOnboarding();
                }
            }

            return true;
        }
    } catch (err) {
        console.error("Error verificando sesión:", err);
        if (viewWelcome) viewWelcome.style.display = 'flex';
        if (viewDash) viewDash.style.display = 'none';
    }
    return false;
}

// ── WIZARD DE CONFIGURACIÓN INICIAL (POST-VINCULACIÓN MELI) ───────
function abrirWizardOnboarding() {
    const modal = document.getElementById('modalWizardOnboarding');
    if (!modal) return;

    // Pre-llenar email si está disponible
    const emailInput = document.getElementById('wizAlertEmail');
    if (emailInput && currentUser && currentUser.email) {
        if (!emailInput.value || emailInput.value.includes('meli_')) {
            if (!currentUser.email.includes('meli_')) {
                emailInput.value = currentUser.email;
            }
        }
    }

    // Reset a paso 1
    retrocederWizardPaso1();

    modal.style.display = 'flex';
}

function cerrarWizardOnboarding() {
    const modal = document.getElementById('modalWizardOnboarding');
    if (modal) modal.style.display = 'none';
}

function avanzarWizardPaso2() {
    const step1 = document.getElementById('wizardStep1');
    const step2 = document.getElementById('wizardStep2');
    const step3 = document.getElementById('wizardStep3');
    const b1 = document.getElementById('wizBullet1');
    const b2 = document.getElementById('wizBullet2');
    const b3 = document.getElementById('wizBullet3');
    const tag = document.getElementById('wizardStepTag');
    const title = document.getElementById('wizardStepTitle');

    if (step1) step1.style.display = 'none';
    if (step2) step2.style.display = 'block';
    if (step3) step3.style.display = 'none';

    if (b1) b1.classList.add('active');
    if (b2) b2.classList.add('active');
    if (b3) b3.classList.remove('active');

    if (tag) tag.textContent = 'Paso 2 de 3 · Alertas de WhatsApp y Email';
    if (title) title.textContent = 'Destinatarios de Alertas';

    // Pre-llenar email si está vacío
    const emailInput = document.getElementById('wizAlertEmail');
    if (emailInput && (!emailInput.value || emailInput.value.includes('meli_'))) {
        if (currentUser && currentUser.email && !currentUser.email.includes('meli_')) {
            emailInput.value = currentUser.email;
        }
    }
    // Pre-llenar nombre
    const nameInput = document.getElementById('wizWaName');
    if (nameInput && !nameInput.value && currentUser && currentUser.full_name) {
        nameInput.value = currentUser.full_name;
    }
}

function retrocederWizardPaso1() {
    const step1 = document.getElementById('wizardStep1');
    const step2 = document.getElementById('wizardStep2');
    const step3 = document.getElementById('wizardStep3');
    const b1 = document.getElementById('wizBullet1');
    const b2 = document.getElementById('wizBullet2');
    const b3 = document.getElementById('wizBullet3');
    const tag = document.getElementById('wizardStepTag');
    const title = document.getElementById('wizardStepTitle');

    if (step1) step1.style.display = 'block';
    if (step2) step2.style.display = 'none';
    if (step3) step3.style.display = 'none';

    if (b1) b1.classList.add('active');
    if (b2) b2.classList.remove('active');
    if (b3) b3.classList.remove('active');

    if (tag) tag.textContent = 'Paso 1 de 3 · Depósito y Reposición';
    if (title) title.textContent = 'Parámetros del Depósito Full';
}

function retrocederWizardPaso2() {
    avanzarWizardPaso2();
}

async function avanzarWizardPaso3() {
    const email = document.getElementById('wizAlertEmail').value.trim();
    const phone = document.getElementById('wizWaPhone').value.trim();
    const name = document.getElementById('wizWaName').value.trim() || (currentUser?.full_name || 'Encargado');
    const days = document.getElementById('wizWaDays').value;
    const time = document.getElementById('wizWaTime').value;
    const transitDays = parseInt(document.getElementById('wizTransitDays')?.value, 10) || 3;
    const safetyStock = parseInt(document.getElementById('wizSafetyStock').value, 10) || 2;
    const targetDays = parseInt(document.getElementById('wizTargetDays').value, 10) || 30;

    if (!email) {
        alert("Por favor completá un correo electrónico para recibir el resumen matutino.");
        document.getElementById('wizAlertEmail').focus();
        return;
    }

    if (!phone) {
        alert("Por favor completá un celular de WhatsApp para las alertas urgentes.");
        document.getElementById('wizWaPhone').focus();
        return;
    }

    const btn = document.getElementById('btnWizFinish');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Guardando y enviando verificación...';
    }

    const token = getToken();
    try {
        if (token) {
            // 1. Guardar parámetros en user_settings con send_welcome: true (dispara email con código y WhatsApp)
            await fetch(`${API_BASE}/full/settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    default_lead_time_days: transitDays,
                    default_safety_stock_days: safetyStock,
                    target_coverage_days: targetDays,
                    notify_email: true,
                    alert_email: email,
                    notify_whatsapp: true,
                    whatsapp_phone: phone,
                    send_welcome: true
                })
            });

            // 2. Guardar depósito 1 (Mercado Envíos Full)
            await fetch(`${API_BASE}/full/warehouses`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    code: 'meli_full',
                    name: 'Mercado Envíos Full (Bs As)',
                    city: 'Buenos Aires',
                    transit_days: transitDays,
                    target_stock_days: targetDays
                })
            });

            // 3. Guardar destinatario de WhatsApp
            await fetch(`${API_BASE}/full/recipients`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({
                    name: name,
                    phone: phone,
                    role: 'admin',
                    warehouse_filter: 'all',
                    alert_days: days,
                    alert_time: time
                })
            });

            // 4. Disparar sincronización de MeLi en segundo plano
            fetch(`${API_BASE}/full/sync`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(e => console.warn("Sync bg:", e));
        }

        // Actualizar variables en memoria
        if (WAREHOUSES.meli_full) {
            WAREHOUSES.meli_full.defaultTransit = transitDays;
            WAREHOUSES.meli_full.defaultTarget = targetDays;
        }

        // Pasar visualmente al Paso 3 de verificación
        const step1 = document.getElementById('wizardStep1');
        const step2 = document.getElementById('wizardStep2');
        const step3 = document.getElementById('wizardStep3');
        const b1 = document.getElementById('wizBullet1');
        const b2 = document.getElementById('wizBullet2');
        const b3 = document.getElementById('wizBullet3');
        const tag = document.getElementById('wizardStepTag');
        const title = document.getElementById('wizardStepTitle');

        if (step1) step1.style.display = 'none';
        if (step2) step2.style.display = 'none';
        if (step3) step3.style.display = 'block';

        if (b1) b1.classList.add('active');
        if (b2) b2.classList.add('active');
        if (b3) b3.classList.add('active');

        if (tag) tag.textContent = 'Paso 3 de 3 · Verificación de Canales';
        if (title) title.textContent = 'Confirmación de Contacto';

        const emailTarget = document.getElementById('wizConfirmEmailTarget');
        if (emailTarget) emailTarget.textContent = email;

        const phoneTarget = document.getElementById('wizConfirmPhoneTarget');
        if (phoneTarget) phoneTarget.textContent = phone;

        const codeInput = document.getElementById('wizEmailCodeInput');
        if (codeInput) {
            codeInput.value = '';
            setTimeout(() => codeInput.focus(), 150);
        }

    } catch (err) {
        console.error("Error guardando paso 2:", err);
        alert("Ocurrió un error guardando la configuración: " + err.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Guardar y Enviar Verificación';
        }
    }
}

async function confirmarCodigoWizard() {
    const codeInput = document.getElementById('wizEmailCodeInput');
    const code = codeInput ? codeInput.value.trim() : '';
    const email = document.getElementById('wizAlertEmail')?.value.trim() || (currentUser?.email || '');

    if (!code || code.length !== 6) {
        alert("Por favor ingresá el código de 6 dígitos que te enviamos por correo.");
        if (codeInput) codeInput.focus();
        return;
    }

    const btn = document.getElementById('btnWizVerifyConfirm');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Validando código...';
    }

    const token = getToken();
    try {
        let headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}/full/verify/check-email`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ code: code, email: email })
        });
        const data = await res.json();

        if (data.ok && data.verified) {
            // Marcar wizard como completado
            if (currentUser && currentUser.id) {
                localStorage.setItem('enviobot_wizard_completed_' + currentUser.id, 'true');
            } else {
                localStorage.setItem('enviobot_wizard_completed', 'true');
            }

            cerrarWizardOnboarding();

            // Mostrar dashboard principal y consultar datos reales
            const viewWelcome = document.getElementById('viewOnboardingWelcome');
            const viewDash = document.getElementById('viewMainDashboard');
            if (viewWelcome) viewWelcome.style.display = 'none';
            if (viewDash) viewDash.style.display = 'block';

            alert("Casilla de correo y número de WhatsApp vinculados correctamente. Tus canales de alerta quedaron activos.\n\nCargando tus publicaciones reales...");

            await cargarDatos();
        } else {
            alert(data.error || "Código incorrecto o expirado. Verificá tu correo o hacé clic en 'Reenviar código'.");
        }
    } catch (e) {
        console.error("Error verificando código:", e);
        alert("Error de conexión: " + e.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Confirmar y Ver Publicaciones';
        }
    }
}

async function reenviarCodigoWizard(e) {
    if (e) e.preventDefault();
    const email = document.getElementById('wizAlertEmail')?.value.trim() || (currentUser?.email || '');
    if (!email) {
        alert("No se encontró la casilla de correo.");
        return;
    }

    const token = getToken();
    try {
        let headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}/full/verify/send-email`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ email: email })
        });
        const data = await res.json();
        if (data.ok) {
            alert(`Código de verificación reenviado a ${email}.\nRevisá tu bandeja de entrada o spam.`);
        } else {
            alert(data.error || "No se pudo reenviar el código.");
        }
    } catch (e) {
        alert("Error de conexión: " + e.message);
    }
}

function saltarVerificacionWizard(e) {
    if (e) e.preventDefault();
    // Marcar wizard como completado
    if (currentUser && currentUser.id) {
        localStorage.setItem('enviobot_wizard_completed_' + currentUser.id, 'true');
    } else {
        localStorage.setItem('enviobot_wizard_completed', 'true');
    }

    cerrarWizardOnboarding();

    const viewWelcome = document.getElementById('viewOnboardingWelcome');
    const viewDash = document.getElementById('viewMainDashboard');
    if (viewWelcome) viewWelcome.style.display = 'none';
    if (viewDash) viewDash.style.display = 'block';

    alert("Configuración inicial guardada.\n\nPodrás confirmar la vinculación de tu correo más adelante desde el botón de Configuración en el panel.");

    cargarDatos();
}

// ── Inicialización ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    // 0. Inicializar Branding y Co-Branding de la cuenta
    if (typeof inicializarBranding === 'function') {
        inicializarBranding();
    }

    // 0b. Vuelta del acceso con Google: el servidor deja el token (o el error) en el
    // fragmento (#...), que no viaja a los logs. Se lee y se borra de la barra.
    const hashGoogle = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const googleToken = hashGoogle.get('google_token');
    const googleError = hashGoogle.get('google_error');
    if (googleToken || googleError) {
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }
    if (googleToken) {
        localStorage.setItem('enviobot_full_token', googleToken);
        localStorage.setItem('token', googleToken);
    }

    // 1. Detectar si viene token en la URL desde OAuth (?auth_token=... o ?token=...)
    const params = new URLSearchParams(window.location.search);
    const tokenFromUrl = params.get('auth_token') || params.get('token');
    if (tokenFromUrl) {
        localStorage.setItem('enviobot_full_token', tokenFromUrl);
        localStorage.setItem('token', tokenFromUrl);
    }

    const hasMlOk = params.get('ml') === 'ok';
    if (hasMlOk) {
        window.history.replaceState({}, document.title, window.location.pathname);
        showToast("Cuenta de Mercado Libre conectada con éxito.", "success");
    } else if (params.get('ml') === 'error') {
        const msg = params.get('msg') || 'Error en la autorización de MercadoLibre';
        showToast(`Error: ${msg}`, 'error');
        window.history.replaceState({}, document.title, window.location.pathname);
    }

    // 2. Verificar código de vinculación por email desde link de correo (?verify_code=...&email=...)
    const verifyCode = params.get('verify_code');
    if (verifyCode) {
        const verifyEmail = params.get('email') || '';
        try {
            const token = getToken();
            let headers = { 'Content-Type': 'application/json' };
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const vRes = await fetch(`${API_BASE}/full/verify/check-email`, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ code: verifyCode, email: verifyEmail })
            });
            const vData = await vRes.json();
            if (vData.ok && vData.verified) {
                showToast("Casilla de correo vinculada y confirmada con éxito.", "success");
                actualizarEstadoVerificacionEmail(true);
            } else {
                showToast("No se pudo verificar el correo: " + (vData.error || "código inválido."), "error");
            }
        } catch (err) {
            console.error("Error verificando código desde URL:", err);
        }
        window.history.replaceState({}, document.title, window.location.pathname);
    }

    // 3. Poblar selectores con depósito Villa Celina
    poblarSelectoresDepositos();

    // 4. Verificar sesión y estado de vinculación
    const hasActiveSession = await checkUserSession();

    if (googleError) {
        const errBox = document.getElementById('mainAuthErrorMsg');
        if (errBox && !hasActiveSession) {
            errBox.textContent = googleError;
            errBox.style.display = 'block';
        } else {
            showToast(googleError, 'error');
        }
    }

    // 5. Cargar datos reales de MeLi directamente
    if (hasActiveSession) {
        await cargarSettingsBackend();
        cargarDatos();
        cargarHistorialColectas(true);
        cargarMonitorEventosLogisticos();
        cargarAvisos(true);
        setInterval(() => { const m = document.getElementById('modalAvisos'); cargarAvisos(!(m && m.style.display === 'flex')); }, 5 * 60 * 1000);
    }

    // 7. Verificar visibilidad del botón de instalación de aplicación en escritorio
    checkPwaInstallState();
});

// ── Control de Pantalla Completa para la Card de Stock y Colectas ───────────
function toggleFullscreenTable() {
    const card = document.getElementById('cardStockPrincipal');
    const btnText = document.getElementById('btnToggleFullscreenText');
    const iconExp = document.getElementById('fsIconExpand');
    const iconComp = document.getElementById('fsIconCompress');
    if (!card) return;

    card.classList.toggle('card-fullscreen');
    const isFull = card.classList.contains('card-fullscreen');

    if (btnText) {
        btnText.textContent = isFull ? 'Ventana Normal' : 'Pantalla Completa';
    }
    if (iconExp && iconComp) {
        iconExp.style.display = isFull ? 'none' : 'inline-block';
        iconComp.style.display = isFull ? 'inline-block' : 'none';
    }

    if (isFull) {
        document.body.style.overflow = 'hidden';
    } else {
        document.body.style.overflow = '';
    }
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const card = document.getElementById('cardStockPrincipal');
        if (card && card.classList.contains('card-fullscreen')) {
            toggleFullscreenTable();
        }
    }
});

// -------------------------------------------------------------
// PANEL DE ADMINISTRACIÓN Y CONTROL MANUAL DE CLIENTES
// -------------------------------------------------------------

let adminClientsData = [];

function abrirModalAdminClientes() {
    const modal = document.getElementById('modalAdminClientes');
    if (modal) {
        modal.style.display = 'flex';
        cargarClientesAdmin();
    }
}

function cerrarModalAdminClientes() {
    const modal = document.getElementById('modalAdminClientes');
    if (modal) modal.style.display = 'none';
}

async function cargarClientesAdmin() {
    const token = getToken();
    const tbody = document.getElementById('adminClientsTableBody');
    const statsEl = document.getElementById('adminClientsStats');
    if (!tbody || !token) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="5" style="text-align: center; padding: 24px; color: var(--text2);">
                Cargando clientes desde la base de datos...
            </td>
        </tr>
    `;

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        if (!data.ok) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #ef4444; padding: 18px;">${data.error || 'No se pudo cargar la lista.'}</td></tr>`;
            return;
        }

        adminClientsData = data.clients || [];
        renderClientesAdmin(adminClientsData);

        const conFull = adminClientsData.filter(c => c.has_full).length;
        const bloqueados = adminClientsData.filter(c => c.is_blocked).length;
        if (statsEl) {
            statsEl.textContent = `Total: ${adminClientsData.length} clientes · Con Full: ${conFull} · Bloqueados: ${bloqueados}`;
        }
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #ef4444; padding: 18px;">Error: ${err.message}</td></tr>`;
    }
}

function filtrarClientesAdmin() {
    const query = (document.getElementById('adminClientSearchInput')?.value || '').trim().toLowerCase();
    if (!query) {
        renderClientesAdmin(adminClientsData);
        return;
    }

    const filtered = adminClientsData.filter(c => {
        const email = (c.email || '').toLowerCase();
        const name = (c.full_name || '').toLowerCase();
        const biz = (c.business_name || '').toLowerCase();
        const notes = (c.admin_notes || '').toLowerCase();
        return email.includes(query) || name.includes(query) || biz.includes(query) || notes.includes(query);
    });

    renderClientesAdmin(filtered);
}

function renderClientesAdmin(clients) {
    const tbody = document.getElementById('adminClientsTableBody');
    if (!tbody) return;

    if (!clients || clients.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align: center; padding: 24px; color: var(--text2);">
                    No se encontraron clientes con ese criterio de búsqueda.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = '';
    clients.forEach(c => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid var(--border)';
        tr.id = `adminRowClient_${c.id}`;

        const pedidosBadge = c.has_pedidos 
            ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
            : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;

        const fullBadge = c.has_full 
            ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
            : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;

        const inboundBadge = c.has_inbound 
            ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
            : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;

        const blockBadge = c.is_blocked
            ? `<span style="color: #ef4444; font-weight: 700; font-size: 11px;">Bloqueado</span>`
            : `<span style="color: var(--text2); font-size: 11px;">Activo</span>`;

        tr.innerHTML = `
            <td style="padding: 10px 12px; vertical-align: middle;">
                <div style="font-weight: 700; color: var(--text);">${c.email}</div>
                <div style="font-size: 11.5px; color: var(--text2); margin-top: 2px;">
                    ${c.full_name || 'Sin nombre'} · ID #${c.id} · ${c.ml_accounts_count} cta(s) MeLi
                    ${c.business_name ? ` · <span style="color: var(--accent);">${c.business_name}</span>` : ''}
                </div>
            </td>
            <td style="padding: 10px 12px; text-align: center; vertical-align: middle;">
                <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" id="chkAdminPedidos_${c.id}" ${c.has_pedidos ? 'checked' : ''} onchange="adminTogglePedidos(${c.id}, this.checked)" style="cursor: pointer; width: 16px; height: 16px;">
                    <span id="badgeAdminPedidos_${c.id}">${pedidosBadge}</span>
                </label>
            </td>
            <td style="padding: 10px 12px; text-align: center; vertical-align: middle;">
                <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" id="chkAdminFull_${c.id}" ${c.has_full ? 'checked' : ''} onchange="adminToggleFull(${c.id}, this.checked)" style="cursor: pointer; width: 16px; height: 16px;">
                    <span id="badgeAdminFull_${c.id}">${fullBadge}</span>
                </label>
            </td>
            <td style="padding: 10px 12px; text-align: center; vertical-align: middle;">
                <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" id="chkAdminInbound_${c.id}" ${c.has_inbound ? 'checked' : ''} onchange="adminToggleInbound(${c.id}, this.checked)" style="cursor: pointer; width: 16px; height: 16px;">
                    <span id="badgeAdminInbound_${c.id}">${inboundBadge}</span>
                </label>
            </td>
            <td style="padding: 10px 12px; text-align: center; vertical-align: middle;">
                <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
                    <input type="checkbox" id="chkAdminBlock_${c.id}" ${c.is_blocked ? 'checked' : ''} onchange="adminToggleBlock(${c.id}, this.checked)" style="cursor: pointer; width: 16px; height: 16px;">
                    <span id="badgeAdminBlock_${c.id}">${blockBadge}</span>
                </label>
            </td>
            <td style="padding: 10px 12px; vertical-align: middle;">
                <input type="text" id="adminNote_${c.id}" value="${(c.admin_notes || '').replace(/"/g, '&quot;')}" placeholder="Anotaciones administrativas..." class="auth-input" style="padding: 6px 10px; font-size: 12px; margin: 0; width: 100%;">
            </td>
            <td style="padding: 10px 12px; text-align: right; vertical-align: middle;">
                <button type="button" id="btnAdminSaveNote_${c.id}" onclick="adminGuardarNotas(${c.id})" class="btn btn-secondary btn-sm" style="font-size: 11px; padding: 5px 12px; white-space: nowrap;">
                    Guardar
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function adminTogglePedidos(userId, enable) {
    const token = getToken();
    const chk = document.getElementById(`chkAdminPedidos_${userId}`);
    const badge = document.getElementById(`badgeAdminPedidos_${userId}`);
    if (!token) return;

    if (chk) chk.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients/${userId}/toggle-pedidos`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ enable })
        });
        const data = await res.json();
        if (data.ok) {
            const c = adminClientsData.find(item => item.id === userId);
            if (c) c.has_pedidos = enable;

            if (badge) {
                badge.innerHTML = enable
                    ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
                    : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;
            }
        } else {
            alert(data.error || 'No se pudo actualizar el estado de Pedidos.');
            if (chk) chk.checked = !enable;
        }
    } catch (err) {
        alert('Error: ' + err.message);
        if (chk) chk.checked = !enable;
    } finally {
        if (chk) chk.disabled = false;
    }
}

async function adminToggleFull(userId, enable) {
    const token = getToken();
    const chk = document.getElementById(`chkAdminFull_${userId}`);
    const badge = document.getElementById(`badgeAdminFull_${userId}`);
    if (!token) return;

    if (chk) chk.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients/${userId}/toggle-full`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ enable })
        });
        const data = await res.json();
        if (data.ok) {
            const c = adminClientsData.find(item => item.id === userId);
            if (c) c.has_full = enable;

            if (badge) {
                badge.innerHTML = enable
                    ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
                    : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;
            }
        } else {
            alert(data.error || 'No se pudo actualizar el estado de Full.');
            if (chk) chk.checked = !enable;
        }
    } catch (err) {
        alert('Error: ' + err.message);
        if (chk) chk.checked = !enable;
    } finally {
        if (chk) chk.disabled = false;
    }
}

async function adminToggleInbound(userId, enable) {
    const token = getToken();
    const chk = document.getElementById(`chkAdminInbound_${userId}`);
    const badge = document.getElementById(`badgeAdminInbound_${userId}`);
    if (!token) return;

    if (chk) chk.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients/${userId}/toggle-inbound`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ enable })
        });
        const data = await res.json();
        if (data.ok) {
            const c = adminClientsData.find(item => item.id === userId);
            if (c) c.has_inbound = enable;

            if (badge) {
                badge.innerHTML = enable
                    ? `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Habilitado</span>`
                    : `<span style="background: rgba(239, 68, 68, 0.15); color: #ef4444; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Sin acceso</span>`;
            }
        } else {
            alert(data.error || 'No se pudo actualizar el estado de Colectas.');
            if (chk) chk.checked = !enable;
        }
    } catch (err) {
        alert('Error: ' + err.message);
        if (chk) chk.checked = !enable;
    } finally {
        if (chk) chk.disabled = false;
    }
}

async function adminToggleBlock(userId, isBlocked) {
    const token = getToken();
    const chk = document.getElementById(`chkAdminBlock_${userId}`);
    const badge = document.getElementById(`badgeAdminBlock_${userId}`);
    if (!token) return;

    if (chk) chk.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients/${userId}/toggle-block`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ is_blocked: isBlocked })
        });
        const data = await res.json();
        if (data.ok) {
            const c = adminClientsData.find(item => item.id === userId);
            if (c) c.is_blocked = isBlocked;

            if (badge) {
                badge.innerHTML = isBlocked
                    ? `<span style="color: #ef4444; font-weight: 700; font-size: 11px;">Bloqueado</span>`
                    : `<span style="color: var(--text2); font-size: 11px;">Activo</span>`;
            }
        } else {
            alert(data.error || 'No se pudo actualizar el bloqueo.');
            if (chk) chk.checked = !isBlocked;
        }
    } catch (err) {
        alert('Error: ' + err.message);
        if (chk) chk.checked = !isBlocked;
    } finally {
        if (chk) chk.disabled = false;
    }
}

async function adminGuardarNotas(userId) {
    const token = getToken();
    const noteInput = document.getElementById(`adminNote_${userId}`);
    const btn = document.getElementById(`btnAdminSaveNote_${userId}`);
    if (!token || !noteInput) return;

    const notes = noteInput.value.trim();
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Guardando...';
    }

    try {
        const res = await fetch(`${API_BASE}/full/admin/clients/${userId}/notes`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ admin_notes: notes })
        });
        const data = await res.json();
        if (data.ok) {
            const c = adminClientsData.find(item => item.id === userId);
            if (c) c.admin_notes = notes;
            if (btn) {
                btn.textContent = 'Guardado';
                setTimeout(() => {
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = 'Guardar';
                    }
                }, 1400);
            }
        } else {
            alert(data.error || 'No se pudieron guardar las notas.');
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Guardar';
            }
        }
    } catch (err) {
        alert('Error: ' + err.message);
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Guardar';
        }
    }
}

// -------------------------------------------------------------
// PWA & INSTALACIÓN AUTOMÁTICA EN ESCRITORIO (WINDOWS / CHROME / EDGE)
// -------------------------------------------------------------
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.deferredPrompt = e;
    deferredPrompt = e;
    const btnTop = document.getElementById('btnInstallDesktopApp');
    if (btnTop) btnTop.style.display = 'inline-flex';
});

window.addEventListener('appinstalled', () => {
    window.deferredPrompt = null;
    deferredPrompt = null;
    const btnTop = document.getElementById('btnInstallDesktopApp');
    if (btnTop) btnTop.style.display = 'none';
    showToast('EnvioBot Full se instaló en tu escritorio con éxito.', 'success');
});

function checkPwaInstallState() {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const btnTop = document.getElementById('btnInstallDesktopApp');
    if (!btnTop) return;
    if (isStandalone) {
        btnTop.style.display = 'none';
    } else {
        btnTop.style.display = 'inline-flex';
    }
}

async function instalarAppEscritorio() {
    const promptEvent = window.deferredPrompt || deferredPrompt;
    if (promptEvent) {
        promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        if (outcome === 'accepted') {
            window.deferredPrompt = null;
            deferredPrompt = null;
            const btnTop = document.getElementById('btnInstallDesktopApp');
            if (btnTop) btnTop.style.display = 'none';
            showToast('Acceso directo de EnvioBot Full instalado con éxito.', 'success');
        }
    } else {
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        if (isStandalone) {
            showToast('EnvioBot Full ya está ejecutándose como aplicación en tu equipo.', 'info');
            return;
        }

        // Descargar o ejecutar script de acceso directo para Windows sin preguntas de Chrome
        descargarAccesoDirectoWindows();
    }
}

function descargarAccesoDirectoWindows() {
    const batLines = [
        '@echo off',
        'chcp 65001 >nul',
        'echo Creando acceso directo en el escritorio de Windows...',
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [System.Environment]::GetFolderPath(\'Desktop\'); $shortcutPath = [System.IO.Path]::Combine($desktop, \'EnvioBot Full.lnk\'); $chrome = \'${env:ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe\'; if (-not (Test-Path $chrome)) { $chrome = \'${env:ProgramFiles(x86)}\\Google\\Chrome\\Application\\chrome.exe\' }; if (-not (Test-Path $chrome)) { $chrome = \'${env:LocalAppData}\\Google\\Chrome\\Application\\chrome.exe\' }; if (-not (Test-Path $chrome)) { $chrome = \'${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe\' }; $s = $ws.CreateShortcut($shortcutPath); $s.TargetPath = $chrome; $s.Arguments = \'--app=https://enviobot.com.ar/full/ --start-maximized\'; $s.Description = \'EnvioBot Full\'; $s.Save(); Write-Host \'Acceso directo creado exitosamente.\'"',
        'echo Acceso directo creado con exito en tu escritorio.',
        'timeout /t 3 >nul'
    ];
    const batContent = batLines.join('\r\n') + '\r\n';
    const blob = new Blob([batContent], { type: 'application/bat' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Instalar_EnvioBot_Full_Escritorio.bat';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Descargando instalador de escritorio de 1 clic.', 'success');
}

// ── MÓDULO DE CO-BRANDING Y PERSONALIZACIÓN DE MARCA ──────────────────
window.currentBranding = null;
window.currentBrandLogoDataUrl = '';

function inicializarBranding() {
    try {
        const local = localStorage.getItem('enviobot_client_branding');
        if (local) {
            window.currentBranding = JSON.parse(local);
            aplicarBrandingUI(window.currentBranding);
        }
    } catch (e) {
        console.warn("Aviso inicializando branding local:", e);
    }

    configurarDropzoneBranding();
}

function aplicarBrandingUI(branding) {
    if (!branding) return;

    const defaultLogo = document.getElementById('defaultBrandLogo');
    const customLogo = document.getElementById('customBrandLogo');
    const clientLogoImg = document.getElementById('headerClientLogoImg');
    const poweredByPill = document.getElementById('headerPoweredByPill');

    if (branding.brand_enabled && branding.brand_logo_url) {
        // 1. Mostrar logo del cliente y co-branding
        if (defaultLogo) defaultLogo.style.display = 'none';
        if (customLogo) customLogo.style.display = 'flex';
        if (clientLogoImg) {
            clientLogoImg.src = branding.brand_logo_url;
            clientLogoImg.alt = branding.brand_name || 'Logo Empresa';
        }
        if (poweredByPill) {
            poweredByPill.style.display = 'inline-flex';
        }

        // 2. Aplicar colores personalizados si existen
        if (branding.brand_primary_color) {
            const hex = branding.brand_primary_color;
            document.documentElement.style.setProperty('--accent', hex);
            document.documentElement.style.setProperty('--accent-text', hex);
            document.documentElement.style.setProperty('--accent-d', hex);
        }
    } else {
        // Restaurar branding original EnvioBot Full
        if (defaultLogo) defaultLogo.style.display = 'flex';
        if (customLogo) customLogo.style.display = 'none';

        // Restaurar naranja original
        document.documentElement.style.removeProperty('--accent');
        document.documentElement.style.removeProperty('--accent-text');
        document.documentElement.style.removeProperty('--accent-d');
    }
}

function cargarBrandingEnFormulario() {
    let b = window.currentBranding;
    if (!b) {
        try {
            const local = localStorage.getItem('enviobot_client_branding');
            if (local) b = JSON.parse(local);
        } catch (e) {}
    }
    b = b || {
        brand_enabled: false,
        brand_name: '',
        brand_logo_url: '',
        brand_primary_color: '#f5a623',
        brand_show_powered_by: true
    };

    const chkEnabled = document.getElementById('cfgBrandEnabled');
    const inputName = document.getElementById('cfgBrandName');
    const inputColor = document.getElementById('cfgBrandPrimaryColor');
    const hexColor = document.getElementById('cfgBrandColorHex');
    const previewImg = document.getElementById('cfgBrandLogoPreviewImg');
    const noLogoText = document.getElementById('cfgBrandNoLogoText');

    if (chkEnabled) chkEnabled.checked = Boolean(b.brand_enabled);
    if (inputName) {
        let bName = b.brand_name || '';
        if (/copia\s+de\s+seguridad/i.test(bName) || /corel/i.test(bName)) {
            bName = 'Mister Nut';
        }
        inputName.value = bName;
    }
    if (inputColor) inputColor.value = b.brand_primary_color || '#f5a623';
    if (hexColor) hexColor.textContent = b.brand_primary_color || '#f5a623';

    const btnQuitar = document.getElementById('btnQuitarLogo');
    const dropStatus = document.getElementById('dropzoneStatusText');

    if (b.brand_logo_url) {
        window.currentBrandLogoDataUrl = b.brand_logo_url;
        if (previewImg) {
            previewImg.src = b.brand_logo_url;
            previewImg.style.display = 'block';
        }
        if (noLogoText) noLogoText.style.display = 'none';
        if (btnQuitar) btnQuitar.style.display = 'inline-flex';
        if (dropStatus) dropStatus.style.display = 'block';
    } else {
        window.currentBrandLogoDataUrl = '';
        if (previewImg) {
            previewImg.src = '';
            previewImg.style.display = 'none';
        }
        if (noLogoText) noLogoText.style.display = 'block';
        if (btnQuitar) btnQuitar.style.display = 'none';
        if (dropStatus) dropStatus.style.display = 'none';
    }

    actualizarEstadoBrandingForm();
    actualizarPreviewBranding();
}

function actualizarEstadoBrandingForm() {
    const enabled = document.getElementById('cfgBrandEnabled')?.checked || false;
    const container = document.getElementById('cfgBrandFieldsContainer');
    if (!container) return;

    if (enabled) {
        container.style.opacity = '1';
        container.style.pointerEvents = 'auto';
    } else {
        container.style.opacity = '0.65';
    }
    actualizarPreviewBranding();
}

function actualizarPreviewBranding() {
    const name = document.getElementById('cfgBrandName')?.value.trim() || 'Tu Empresa';
    const logoUrl = window.currentBrandLogoDataUrl || document.getElementById('cfgBrandLogoPreviewImg')?.src || '';

    const mockupLogo = document.getElementById('mockupLogoPlaceholder');
    const mockupPowered = document.getElementById('mockupPoweredBy');

    if (mockupLogo) {
        if (logoUrl) {
            mockupLogo.innerHTML = `<img src="${logoUrl}" style="max-height: 44px; max-width: 190px; object-fit: contain;">`;
        } else {
            mockupLogo.textContent = name;
        }
    }
    if (mockupPowered) {
        mockupPowered.style.display = 'inline-flex';
    }
}

function configurarDropzoneBranding() {
    const dropzone = document.getElementById('brandDropzone');
    if (!dropzone) return;

    ['dragenter', 'dragover'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('dragover');
        }, false);
    });

    dropzone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files && files.length > 0) {
            procesarArchivoLogo(files[0]);
        }
    }, false);
}

function manejarSeleccionLogo(event) {
    const files = event.target.files;
    if (files && files.length > 0) {
        procesarArchivoLogo(files[0]);
    }
}

function procesarArchivoLogo(file) {
    if (!file || !file.type.startsWith('image/')) {
        alert("Por favor subí un archivo de imagen válido (PNG, JPG, SVG, WebP).");
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            optimizarYExtraerPaletaLogo(img, file.name);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function optimizarYExtraerPaletaLogo(img, fileName = '') {
    // 1. Crear canvas temporal de análisis
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.naturalWidth || img.width;
    srcCanvas.height = img.naturalHeight || img.height;
    const ctx = srcCanvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const w = srcCanvas.width;
    const h = srcCanvas.height;
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 2. Auto-recorte inteligente de márgenes vacíos o blancos
    let minX = w, minY = h, maxX = 0, maxY = 0;
    let hasAlpha = false;

    for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 240) {
            hasAlpha = true;
            break;
        }
    }

    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];

            let isContent = false;
            if (hasAlpha) {
                isContent = a > 20;
            } else {
                isContent = (r < 245 || g < 245 || b < 245);
            }

            if (isContent) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    if (minX >= maxX || minY >= maxY) {
        minX = 0; minY = 0; maxX = w; maxY = h;
    }

    const pad = 4;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w, maxX + pad);
    maxY = Math.min(h, maxY + pad);

    const cropW = maxX - minX;
    const cropH = maxY - minY;

    // 3. Normalizar altura estándar (104px para retina 2x a 52px de pantalla)
    const targetHeight = 104;
    const targetWidth = Math.round(cropW * (targetHeight / cropH));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.min(480, Math.max(20, targetWidth));
    outCanvas.height = targetHeight;
    const outCtx = outCanvas.getContext('2d');
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';

    outCtx.drawImage(srcCanvas, minX, minY, cropW, cropH, 0, 0, outCanvas.width, outCanvas.height);

    // 4. Extracción de color dominante insignia
    const outData = outCtx.getImageData(0, 0, outCanvas.width, outCanvas.height).data;
    const colorScores = [];

    for (let i = 0; i < outData.length; i += 4) {
        const r = outData[i];
        const g = outData[i + 1];
        const b = outData[i + 2];
        const a = outData[i + 3];

        if (a < 120) continue;

        const hsl = rgbToHsl(r, g, b);
        if (hsl.s > 0.18 && hsl.l > 0.15 && hsl.l < 0.85) {
            const score = hsl.s * (1 - Math.abs(hsl.l - 0.5));
            colorScores.push({ r, g, b, hsl, score });
        }
    }

    let dominantHex = '#f5a623';
    if (colorScores.length > 0) {
        colorScores.sort((a, b) => b.score - a.score);
        const best = colorScores[Math.floor(colorScores.length * 0.15)];
        dominantHex = rgbToHex(best.r, best.g, best.b);
    }

    // 5. Exportar DataURL optimizado
    const optimizedDataUrl = outCanvas.toDataURL('image/png');
    window.currentBrandLogoDataUrl = optimizedDataUrl;

    const previewImg = document.getElementById('cfgBrandLogoPreviewImg');
    const noLogoText = document.getElementById('cfgBrandNoLogoText');
    const btnQuitar = document.getElementById('btnQuitarLogo');
    const dropStatus = document.getElementById('dropzoneStatusText');
    if (previewImg) {
        previewImg.src = optimizedDataUrl;
        previewImg.style.display = 'block';
    }
    if (noLogoText) noLogoText.style.display = 'none';
    if (btnQuitar) btnQuitar.style.display = 'inline-flex';
    if (dropStatus) dropStatus.style.display = 'block';

    // No autocompletar el nombre de la empresa con el nombre del archivo en disco
    const nameInput = document.getElementById('cfgBrandName');
    if (nameInput && (/copia\s+de\s+seguridad/i.test(nameInput.value) || /corel/i.test(nameInput.value))) {
        nameInput.value = 'Mister Nut';
    }

    const colorInput = document.getElementById('cfgBrandPrimaryColor');
    const hexSpan = document.getElementById('cfgBrandColorHex');
    if (colorInput) colorInput.value = dominantHex;
    if (hexSpan) hexSpan.textContent = dominantHex;

    const chkEnabled = document.getElementById('cfgBrandEnabled');
    if (chkEnabled) chkEnabled.checked = true;

    actualizarEstadoBrandingForm();
    actualizarPreviewBranding();
    cambiarColorPrimarioBranding(dominantHex);

    showToast(`Logo optimizado. Color detectado: ${dominantHex}`, "info");
}

function cambiarColorPrimarioBranding(hex) {
    const hexSpan = document.getElementById('cfgBrandColorHex');
    if (hexSpan) hexSpan.textContent = hex;

    document.documentElement.style.setProperty('--accent', hex);
    document.documentElement.style.setProperty('--accent-text', hex);
    document.documentElement.style.setProperty('--accent-d', hex);
}

function cargarDemoMisterNut() {
    const nutDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAI4AAAAvCAYAAAA1vfJDAAAQlUlEQVR4nO1dWWxc13n+zl2Gw01cRFLiroWSLNKRLcnyltiym9RJjSJoaneLg7RFgSLIg/vW9qGPfSkC5KUoWhSG4QJFG6exY8dbZcX7Isu1FlILxUWixOGQHA45C2efuef+xX+G22gWDodD0g/zQQQ595773zP3fuffzn+OBBGhgp2HPzpEs8GP0d7wJBprBgQfiybdJISBanOP+rxdsD2jRIFp2IFpIOIDWXFAMyGqG6C17Id+5LQwtrNDFeTGfPgCjXlfQih+EzZSTBzMBN8nd+Bd1Dg60N/+PLYatvcm2a5B2O4hyJkboKAbsC0ApP4xRPUu6ANPM3moQpwdRtzy0kzwfYRi45CUwNziOdSa3eQKvIVI0o3alAfB2Ag1VB/ZMq0jr54h69o7sGeHQfFFgCRwtyUynND7vwfz1J9ANLRXNM5OI5JwYT5yQZGGkbB8uLXwCyQsvxrtCWsBocQEGqqPlP3eFPSQNfQmrKtvghZnAFvmbqgZ0A+dhvnQcxC70mazonF2GL7IIBKp+ZXPBFuRZxnSjitylRu06KHUZy/CGj4DJKNpk5QHWnMvjOPPrJCGUSHODmIhfJFc/jcVWfKBIBFPzZb93taFX8Ea/t8l0hSAbkDrvg967/EMU1khzg5gLnSeZhbfw9zi55B2rHBjYnPmxkLkEu2uzXx5pcIafIOs4bPrk4YdYrMWYvfBrONaOTpSQfFw+d+isbkXMBv8EJYdBRUwEQw+zz7OiOff1bXYJGzXZbIuvw4KzqStE4lMK3X3HarqoDV3ZcmpaJxtxOzip3TH92uE47cLmqe7YVMKwdgoUvJlaMKgzsbvlqx5rJvnYHvHWCqgpBBgi1XGMJHEGvY4aiCq6rLkVDTONiGccJHL/xuEE3c2RJpVEGKpGbgCb8MfvVqS5rHnbpI98QVg3WUe1xKF/1aaKE0iTkBC6FmyKsTZJngWP1YRFHGOpETwtcHoDXhCn5Z2/fwEaGEiO0cj1vyohiLdRB1bZlEmKsTZBsRSczS7+JEyOZsFy5gPX1RJwY1em7r0OshK54vyYoksQjGDQMkYKBXPalYhzjbAH7mKWBlD6lhyFqH4rQ1dYwdmyZ69ClARZnKtB5WMgCILWU0qxNkGhBI3Ycl1wu4NwKY4IsmpDV1DszcAmdzwvSgVA/ndWccrxNkGBGLXS3SIc4Nlxddkm4uB7b6Wf0qhEKwEKJStLSvE2WLEUrMUSUwWTOlvFEQ2/NHLGPW8ULRQ23uzODOVdaHkOS1QYDrjXhXibDFSVnhlArOciKW8ajL0i9t/Q8HYjXUJRLHFEslLinQUzNQ6FeJsMXyxQdiqrqX8YM0TiF7HtZl/xnTwt4VZsYk3TTEfbL+rPOIoOFMpHSyAaGqGJhZ+SZO+35QlDC+U21mMj2Js7j9wa/7lvO9EOBvuCpc2AGnB9nC2eRVa8r2fkxz7pCAJKOSl1If/QnJqkJgwqU9foNS5l2Cde0l9xtcI1qVXSd78LGef5PBZsqeGSuqvdfk1kjfWGdVrEIyNgGe+oyr62dpHxOSJJt2443sVE/O/yHkzbc8RLCVnSrkDz3FlypPjn8O69EqW87MWcuILWNfPgHyTkOOfwZ6+Cq3rfkjPKORdAncatusS5I33QGFv1veh+VugxdLyKbZnBLbvTtHtq41WmHpDVpJ2K8GR1m3fK7iVgzza3iOAlj11UCzsoAvSdWVFrqKgPTcOeTN3Gps1inRdAkUDyiun6AJgOqF3HktPfiXC+FrBtmBPDYK8ORJk6i2W+Cb52g1c2lgzIPbUPwJTr8X2gRBPLeDm/H9iyv92Rm9FcxdEyRqHvfw47JnrKx816Ca0znshJ87DnhnOejTSdRGwktAaO9IlhAceVWRJvPOPoNActPZ+fK1gONU7llNDO90THGj5oeho+A4MRZ7tW6jAyUaX/y3OH61qiLaDgouySgYrjfnVwahBCOg9JyCaumCNvJ/R1p4bI3viS+hdx4C6VnBbrfMbwnz8JzDu+R2Yj/01tI70Ug4lO+wlCs3lHJfWhV+SPXFu/bDR7yJanC1dwTtqoHUOKM1oL9zecf+rv/15sW/3s6h1rD/iDa0amjDLcFeu4bmNmeAHmYdr2jZFYNvH+ag00hSsqoVx+DSsobfYnyF9/8NKuhz5MF062HMSYuL8ykWipimtuqtW1bC8fobk5EWQLaH3niRj4PeE7b5Ctn9KzXew32E3dkGL+Ai6QzlrWnOPWFmaMX2F1/OAoj4IswaiuYe0jgHovafWEHOeWI7W+wDIOw475AWMKuh7DkPrum+pnYDWdkhpQ5an7d6X/QD8k8TfzXz4xzmfonRdJgpMQdS1pE00Z0/9LlAsAGvoDdV/vfv+jBrcQjjU+udil7OPeIbcH72uaoqXZ8mZTA69AXVV+9BYcxQL4cvwRQc37VBzrbI3dB67a49TW/2jqp/8zGXgdvbseLGI+mDP3yGtpXdplYPQoHWfENrsCLF/oO9/mNfXkO0dh3HiWWitB9dU+kDNmNoLk6x90p0c+5isq+9A3/+Qyi3I0Y9WpljtuVFlHykeAkKedFhnVvFDB9ADOfIByfFPAMOEaDnIBFCmkfyTkENvwL59gYz7vg/R2CEQX4Qc+0j5Y6KhA6KuFRTxwXIPQQt5iV+m+jrVjRBV9crXQf9TWd+fr2EHnzWkqGvNevnsQCvSJaKwQx41x0OxoPptz41BGA5QWx8E+DsUhz313xQNVYconJhAODmFpAypR+rQ61Dr6EZNVRdrJVFjtlMgdq0MITzX73gwFzqHtvpH1RGt/Qjk6NnSMsgsMREBvwNGhtHTuu+H9eV/88sheeN9aO1Hoe9bHfHLECuVPmnIO/8HrecEjFN/ptqmPn+JaG4U5pPPC35x5HNRKhmB2HME5oPPrcizhs+SHP4t9MOnYdz7dNZ97Nlhsi7+CqnB1+A4/VM1Upi0PHLUUo2mbnWNdfVtsr56GVpt89IXMaDtvSdNsskLpPecFNmO7nLBSW4I9uf6vgWjsUOw+U0lohB1u2Ge/mnJut4x7UJjMo6Ww8/klVHn7E0XT5WpBMMfvcY/1FQzILTGdgjdAJWakLRTgEz3K8PoanuPClbzyTM/Y/8A+j3fLk6gtCAMMyP0Ew2dK59Fc7dgJ1yYztU+zN8h1kz6ocdykma5P+Y3/woITkOOvK/CGuGohfnIX6yQhqGu101INzvE6dGktR0SbKa4vjYLxJQR69SkiLSW4z/r25R8NoubgXRfgX3zi4Kpj8XYLRCVL9PM67LCSyUYwlED9T1KxXKpaa6aY/2eJ1XOQus9CW3NyykEvfs4UpdfhdZ7irTWPqEfeGTd64jrXqN+NQdiDb6e3+jKlDJ/bOLYNCkz17A3W762PAZWT+l9j0G++zPY01dI6/jGygkhWGcWsPObiNpzwXZf5SQrrGtnQGE21yM8YIiDEq172TcD19jQ9OJZ2GUkjiWjqthdQRGHyc9msgSwJtTM3MQRjV3CPP0T4t/FytP7nxLSO6bMhXHiWdL2rL9c1eYqe90EJUJAslCtCkGra4PY3VNQHmsXNq0ytFpuoPWcEFrHAMnbX0HrSPtjCoIr+ym/refjZYqeraG3iBOs0jsKS6RgV3Fu7DrEpXGIyQ+g9X+brH39iNjsj3yBQHS4vDPpsLkCMf3BcKrAo1TpwqxWqx6UqJwNNkCaZZgn/gjWxf9Ro8rQDFpyqPN3QgAaLys9/oOi70Xe8bzf2XzoR8q3kaOfZBw3+r+L1OXXOHm1eq1mLK2PLkCcTWRZl2FdO0Opz1+EtTgFb4eB4G4HUqYAacuxxh0g8jKSM81IIJReLrOJmuR8SMlFdpSpyqxKv/jlgbNR1DZBazuQjtDK1Tn2A4xj31cmwxp8jSOTwvNfnELasJNWwJndtVeIupasBtq+U0JU13NyU5kn1Sn2taxk+icX2AE0HNgMyO8meeMDUHAa8Wpg6oAJT7eJhXYDvj06fHuWfjfEEZbTSMnQlpCGwWUdSrbugFiTQtkYBLSWA1tTVsEOq3n/H4JC85C3zhVu66wDhZdU6BZDNPVATl0GJdIrF4VzFygZBSUjOdvzOVbrm4KedqalmX7Eat3btu5yk2OqhbVoqQNC01XuauUjygyORLQ9h2D7Ci+U53CZi4vyzWSvBYfzm+mTsf9BIB5Se7/wQxT1rUK07FORY9a9/FNEnhEVem8GYlebkN/5Ma48fQiXHq9BrD7fo+b4js9tHas4vBfQlyLJ0u4j6vdy8LPFhVxWUuULCoEdaNF6UGWU5cR5yjf9kPrsRbKG391Ud0Rrn2DnmrPSy46nvu8hVSpAvkm6uxKAE5d6+wA2i5ragwIOJ6Qh8mobU69Hc+1xNNbcgyqjhVdqotzQtSoIoafD/BIK1tknNPqfgqhfdQUM5SgVjeW2mcyVkxeJU/Iq1R9wq1JDY+B7ea5dhXnyj0Xqy/8ia/B1nqEnre0gRG0LkOLM9G1VIsEawjj+g7wy8nbxLui9p9IF20sN9K77YLuvIPXVy5zoI84229NDkK5BGEef4imPTEklKoRqsx2L8XGVUsjVWd5x61DbX0LXTBVR3V54BZFkebc1MeCE02wVdnKCVAZ8Q/pbqIhVP/hopkx971Fo9a3rXq7C3bqW1YnE5p50QmlpvkVyvYpnVI1o/eAjnDzMeNSiuZsd6Cy55oM/FHL0A5Luq5Bj7vRyU3bkNF1lmvUDD/P+LGlZDqfag65gP5u6c5oZNo08HyeWsstqV6n7/4Dk2MfgHEs60rDVyNIPP5HtZPOcl7MeG0Vb/SOYD38Ji7JTDqwF6qt60VTTn74fqdw4yg09teR0xwJLa6SKvwe/Y73v8Yx8kzpu+6dJNLavn7ALzlLOxNvy+fC8YjNnh0VjZ/b8T3ieckU9GW0CbmKHldP9oiUd9mW1WZwljqBQRrC5Ii4daevbEkdjyP1PNB18766MsEC9cz+Odf4tdjkPq/tOB9+ja9M/h7Xe1icbAPs1XdYAjvb9A2joLJKf/Csgiyye52qInpNwPPk858gy98cphjRKRgHSqPN1LRwOFzy/7j0aO9c1nOUmjZLZ3LMhg71RHOv8O16MTZ7wZ2o/HHaGG6oP42j78yukYcRTc7DLHJILSXAkdVBgDsnzLxXv4/CUC+/E9cBzWaRhVLY52SYc6/p7MR/+ijyhT1BlNIMLvGoc2Zq53PXJhgSqghFY4/+2NLNdhHw1T9cN88EfwTj8rZxjqkKcbURL3QOipe6BvOcdRpPye8oxM74MLUUwXaOwvYki141rKtFnnnoO+n2/n1cRV4jzNYLTbIGuVasirHLBkSSYkRhXdhXRuE7VkhsP/Cn0vsIT1RXifA22QPFHhhC35lXhlYooywTe2qYuKOFI0PpaprEb+tHfhX7kSWh7V/2ufKgQZwfhDpwlztvwrqLp+SS7rCUVRoqwyy/V77wwnTD6noBx8hku5Cs6RqgQZ4fgDZ2nUc8LvLP6lshnbcOkqQ/I1Z3aVEmCCZjVqp5aa78X+pEnYBzK7QAXQoU4O7j1iRAaZ3TLKJUziFLVAFRFLLR5IqhOCogaJ8D/gUdNU7quu/2ocoC1ztUVKhuFqPzvMTsDX2SIuKyznOCiLZuSINuGM5xEvScM3SK1KoWL+7WGvRBNuVIAG8f/A9+19G8LMaEaAAAAAElFTkSuQmCC";
    window.currentBrandLogoDataUrl = nutDataUrl;

    const chkEnabled = document.getElementById('cfgBrandEnabled');
    const inputName = document.getElementById('cfgBrandName');
    const inputColor = document.getElementById('cfgBrandPrimaryColor');
    const hexSpan = document.getElementById('cfgBrandColorHex');
    const previewImg = document.getElementById('cfgBrandLogoPreviewImg');
    const noLogoText = document.getElementById('cfgBrandNoLogoText');

    if (chkEnabled) chkEnabled.checked = true;
    if (inputName) inputName.value = 'Mister Nut';
    if (inputColor) inputColor.value = '#e67e22';
    if (hexSpan) hexSpan.textContent = '#e67e22';
    if (previewImg) {
        previewImg.src = nutDataUrl;
        previewImg.style.display = 'block';
    }
    if (noLogoText) noLogoText.style.display = 'none';

    const btnQuitar = document.getElementById('btnQuitarLogo');
    const dropStatus = document.getElementById('dropzoneStatusText');
    if (btnQuitar) btnQuitar.style.display = 'inline-flex';
    if (dropStatus) dropStatus.style.display = 'block';

    actualizarEstadoBrandingForm();
    actualizarPreviewBranding();
    cambiarColorPrimarioBranding('#e67e22');

    showToast("Demo de Mister Nut cargada. Hacé clic en 'Guardar Cambios' para conservarla.", "info");
}

function quitarLogoBranding() {
    window.currentBrandLogoDataUrl = '';
    const fileInput = document.getElementById('brandFileInput');
    if (fileInput) fileInput.value = '';

    const previewImg = document.getElementById('cfgBrandLogoPreviewImg');
    const noLogoText = document.getElementById('cfgBrandNoLogoText');
    if (previewImg) {
        previewImg.src = '';
        previewImg.style.display = 'none';
    }
    if (noLogoText) noLogoText.style.display = 'block';

    const btnQuitar = document.getElementById('btnQuitarLogo');
    if (btnQuitar) btnQuitar.style.display = 'none';

    const dropStatus = document.getElementById('dropzoneStatusText');
    if (dropStatus) dropStatus.style.display = 'none';

    actualizarPreviewBranding();
    showToast("Logo eliminado del formulario. Hacé clic en 'Guardar Cambios' para confirmar.", "info");
}

function restaurarBrandingOriginal() {
    const chkEnabled = document.getElementById('cfgBrandEnabled');
    if (chkEnabled) chkEnabled.checked = false;

    window.currentBrandLogoDataUrl = '';
    const fileInput = document.getElementById('brandFileInput');
    if (fileInput) fileInput.value = '';

    const previewImg = document.getElementById('cfgBrandLogoPreviewImg');
    const noLogoText = document.getElementById('cfgBrandNoLogoText');
    if (previewImg) {
        previewImg.src = '';
        previewImg.style.display = 'none';
    }
    if (noLogoText) noLogoText.style.display = 'block';

    const btnQuitar = document.getElementById('btnQuitarLogo');
    const dropStatus = document.getElementById('dropzoneStatusText');
    if (btnQuitar) btnQuitar.style.display = 'none';
    if (dropStatus) dropStatus.style.display = 'none';

    const inputColor = document.getElementById('cfgBrandPrimaryColor');
    const hexSpan = document.getElementById('cfgBrandColorHex');
    if (inputColor) inputColor.value = '#f5a623';
    if (hexSpan) hexSpan.textContent = '#f5a623';

    actualizarEstadoBrandingForm();
    actualizarPreviewBranding();

    aplicarBrandingUI({ brand_enabled: false });
    showToast("Restaurado a EnvioBot Full original.", "info");
}

function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0;
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return { h, s, l };
}

function rgbToHex(r, g, b) {
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// Exponer funciones globales
window.inicializarBranding = inicializarBranding;
window.aplicarBrandingUI = aplicarBrandingUI;
window.cargarBrandingEnFormulario = cargarBrandingEnFormulario;
window.actualizarEstadoBrandingForm = actualizarEstadoBrandingForm;
window.actualizarPreviewBranding = actualizarPreviewBranding;
window.manejarSeleccionLogo = manejarSeleccionLogo;
window.procesarArchivoLogo = procesarArchivoLogo;
window.cambiarColorPrimarioBranding = cambiarColorPrimarioBranding;
window.cargarDemoMisterNut = cargarDemoMisterNut;
window.quitarLogoBranding = quitarLogoBranding;
window.restaurarBrandingOriginal = restaurarBrandingOriginal;

// =====================================================================
// MÓDULO: MONITOR LOGÍSTICO DE MEGA-EVENTOS Y CALENDARIO FULL
// =====================================================================

async function cargarMonitorEventosLogisticos() {
    const banner = document.getElementById('logisticEventBanner');
    if (!banner) return;
    const token = getToken();
    if (!token) {
        banner.style.display = 'none';
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/full/logistic-events`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        if (data.ok && data.next_event) {
            currentLogisticEvents = data.events || [];
            currentNextLogisticEvent = data.next_event;
            const ev = data.next_event;

            const nameEl = document.getElementById('eventNameText');
            const cutoffEl = document.getElementById('eventCutoffBadge');
            const turnosEl = document.getElementById('eventTurnosBadge');
            const msgEl = document.getElementById('eventMessageText');
            const iconEl = document.getElementById('eventIcon');

            if (nameEl) nameEl.textContent = ev.name;

            const [cYear, cMonth, cDay] = ev.inbound_cutoff_date.split('-');
            const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
            const cutoffTexto = `${parseInt(cDay, 10)} de ${meses[parseInt(cMonth, 10) - 1] || cMonth}`;

            if (cutoffEl) {
                if (ev.days_to_cutoff <= 0) {
                    cutoffEl.textContent = `Corte Full: CERRADO (${cutoffTexto})`;
                    cutoffEl.style.background = 'rgba(239, 68, 68, 0.25)';
                    cutoffEl.style.color = '#991b1b';
                } else {
                    cutoffEl.textContent = `Corte Full: ${cutoffTexto} (Faltan ${ev.days_to_cutoff} días)`;
                }
            }

            if (turnosEl) {
                turnosEl.innerHTML = `${iconoSvg('alerta', 12)}Turnos en Celina: demora de ${escapeHtml(ev.typical_turnos_delay_days)} días`;
            }

            if (msgEl) {
                if (ev.days_to_cutoff <= 0) {
                    msgEl.innerHTML = `El período de ingresos a Villa Celina para <strong>${escapeHtml(ev.name)}</strong> ya finalizó. Full opera en <em>Dock Freeze</em> para expedición.`;
                } else if (ev.safe_booking_days_left <= 0) {
                    msgEl.innerHTML = `${iconoSvg('alerta')}<strong>¡Atención crítica!</strong> La demora actual de turnos (${escapeHtml(ev.typical_turnos_delay_days)}d) ya supera los días hasta el corte (${escapeHtml(ev.days_to_cutoff)}d). Si sacás turno hoy, podrías ingresar después de la fecha límite.`;
                } else {
                    msgEl.innerHTML = `Corte de ingresos a Villa Celina el <strong>${cutoffTexto}</strong>. Con turnos a ${ev.typical_turnos_delay_days} días, <strong>te quedan solo ${ev.safe_booking_days_left} días de margen para sacar turno</strong> antes de que se agoten los slots pre-evento.`;
                }
            }

            if (iconEl) {
                iconEl.innerHTML = iconoSvg(ev.is_booking_urgent ? 'campana' : 'calendario', 18).replace('margin-right: 4px;', '');
            }

            // Botón dinámico de buffer
            const pctBuffer = Math.round((ev.demand_multiplier - 1) * 100);
            const btnBuffer = banner.querySelector('button[onclick*="abrirColectaConModoEvento"]');
            if (btnBuffer) {
                const shortName = ev.name.includes('Cyber') ? 'Cyber' : (ev.name.includes('Black') ? 'Black Friday' : 'Evento');
                btnBuffer.innerHTML = `${iconoSvg('paquete')}Planificar para ${escapeHtml(shortName)} (+${escapeHtml(pctBuffer)}%)`;
            }

            banner.style.display = 'flex';
        } else {
            banner.style.display = 'none';
        }
    } catch (err) {
        console.warn("Error cargando eventos logísticos:", err);
        banner.style.display = 'none';
    }
}

function abrirModalCalendarioEventos() {
    const modal = document.getElementById('modalCalendarioEventos');
    if (!modal) return;
    
    const delayInput = document.getElementById('inputTurnosDelayModal');
    if (delayInput && currentNextLogisticEvent) {
        delayInput.value = currentNextLogisticEvent.typical_turnos_delay_days || 7;
    }

    renderizarListaEventosModal(currentLogisticEvents);
    modal.style.display = 'flex';
}

function cerrarModalCalendarioEventos() {
    const modal = document.getElementById('modalCalendarioEventos');
    if (modal) modal.style.display = 'none';
}

async function guardarDemoraTurnosModal() {
    const delayInput = document.getElementById('inputTurnosDelayModal');
    if (!delayInput || !currentNextLogisticEvent) return;

    const delay = parseInt(delayInput.value, 10);
    if (isNaN(delay) || delay < 1) {
        showToast("Ingresá una cantidad de días válida.", "warning");
        return;
    }

    const token = getToken();
    try {
        const res = await fetch(`${API_BASE}/full/logistic-events/${currentNextLogisticEvent.id}/turnos-delay`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ delay_days: delay })
        });
        const data = await res.json();
        if (data.ok) {
            showToast(`Demora de turnos en Celina actualizada a ${delay} días.`, "success");
            await cargarMonitorEventosLogisticos();
            renderizarListaEventosModal(currentLogisticEvents);
        } else {
            showToast("No se pudo actualizar la demora: " + (data.error || "error"), "error");
        }
    } catch (err) {
        console.error("Error actualizando demora de turnos:", err);
        showToast("Error de conexión al guardar demora.", "error");
    }
}

function renderizarListaEventosModal(events) {
    const container = document.getElementById('listaEventosLogisticosContainer');
    if (!container) return;

    if (!events || events.length === 0) {
        container.innerHTML = `
            <div style="padding: 24px; text-align: center; color: var(--text2); font-size: 13px;">
                No hay eventos logísticos configurados en este momento.
            </div>
        `;
        return;
    }

    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const fmt = (dStr) => {
        if (!dStr) return '—';
        const [y, m, d] = dStr.split('-');
        return `${parseInt(d, 10)} ${meses[parseInt(m, 10) - 1] || m} ${y}`;
    };

    container.innerHTML = events.map(ev => {
        const pctBuffer = Math.round((ev.demand_multiplier - 1) * 100);
        const isUrgent = ev.is_booking_urgent;
        const borderColor = isUrgent ? 'rgba(239, 68, 68, 0.4)' : 'var(--border)';

        let statusText = 'Próximo';
        let statusColor = '#3b82f6';
        if (ev.status === 'inbound_warning') {
            statusText = `${iconoSvg('alerta', 12)}Ventana de Ingreso Crítica`;
            statusColor = '#f59e0b';
        } else if (ev.status === 'inbound_locked') {
            statusText = `${iconoSvg('candado', 12)}Dock Freeze (Ingreso Cerrado)`;
            statusColor = '#ef4444';
        } else if (ev.status === 'event_active') {
            statusText = `${iconoSvg('llama', 12)}Evento en Curso`;
            statusColor = '#10b981';
        }

        return `
            <div style="background: var(--surface); border: 1.5px solid ${borderColor}; border-radius: 8px; padding: 14px 16px;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; margin-bottom: 8px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <strong style="font-size: 15px; color: var(--text);">${ev.name}</strong>
                            <span style="font-size: 11px; font-weight: 700; color: ${statusColor}; background: rgba(0,0,0,0.2); padding: 2px 7px; border-radius: 4px; border: 1px solid ${statusColor};">
                                ${statusText}
                            </span>
                        </div>
                        <div style="font-size: 12px; color: var(--text2); margin-top: 3px;">
                            Fecha del evento: <strong>${fmt(ev.event_start)} al ${fmt(ev.event_end)}</strong>
                        </div>
                    </div>
                    <button type="button" class="btn btn-sm" onclick="cerrarModalCalendarioEventos(); abrirColectaConModoEvento(${ev.demand_multiplier}, '${ev.name}');" style="background: var(--accent); color: #111; font-weight: 800; font-size: 11.5px; padding: 5px 12px;">
                        Planificar con +${pctBuffer}%
                    </button>
                </div>

                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; background: var(--surf2); border-radius: 6px; padding: 10px 12px; margin-top: 8px; font-size: 12px;">
                    <div>
                        <div style="color: var(--text2); font-size: 11px;">Corte de Ingreso Full:</div>
                        <strong style="color: #ff8080;">${fmt(ev.inbound_cutoff_date)}</strong>
                        <div style="font-size: 11px; color: var(--text2);">Faltan: <strong>${ev.days_to_cutoff} días</strong></div>
                    </div>
                    <div>
                        <div style="color: var(--text2); font-size: 11px;">Congelamiento (Dock Freeze):</div>
                        <strong style="color: #f59e0b;">${fmt(ev.dock_freeze_start)}</strong>
                        <div style="font-size: 11px; color: var(--text2);">Muelle cerrado a recepción</div>
                    </div>
                    <div>
                        <div style="color: var(--text2); font-size: 11px;">Margen Seguro para Turno:</div>
                        <strong style="color: ${ev.safe_booking_days_left <= 3 ? '#ff4d4d' : 'var(--good)'};">
                            ${ev.safe_booking_days_left > 0 ? `${ev.safe_booking_days_left} días restantes` : '0 días (Turnos colapsados)'}
                        </strong>
                        <div style="font-size: 11px; color: var(--text2);">Demora en Celina: ${ev.typical_turnos_delay_days}d</div>
                    </div>
                </div>

                <div style="font-size: 11.5px; color: var(--text2); margin-top: 8px; line-height: 1.4;">
                    ${ev.description || ''}
                </div>
            </div>
        `;
    }).join('');
}

function abrirColectaConModoEvento(multiplier = null, eventName = null) {
    if (!multiplier && currentNextLogisticEvent) {
        multiplier = currentNextLogisticEvent.demand_multiplier || 1.5;
    }
    if (!eventName && currentNextLogisticEvent) {
        eventName = currentNextLogisticEvent.name || 'Evento Comercial';
    }
    if (!multiplier) multiplier = 1.5;
    if (!eventName) eventName = 'Mega-Evento';

    activeColectaMultiplier = multiplier;
    activeColectaEventName = eventName;

    abrirModalColecta(null, { multiplier: activeColectaMultiplier, eventName: activeColectaEventName, keepMultiplier: true });

    const pct = Math.round((multiplier - 1) * 100);
    showToast(`Modo ${eventName} activado (+${pct}% demanda buffer)`, "info");
}

window.cargarMonitorEventosLogisticos = cargarMonitorEventosLogisticos;
window.abrirModalCalendarioEventos = abrirModalCalendarioEventos;
window.cerrarModalCalendarioEventos = cerrarModalCalendarioEventos;
window.guardarDemoraTurnosModal = guardarDemoraTurnosModal;
window.abrirColectaConModoEvento = abrirColectaConModoEvento;
window.quitarModoEventoColecta = quitarModoEventoColecta;




// Cada ventana que se abre tiene su botón Volver arriba (además de la ✕); vuelve a donde estabas.
function agregarBotonesVolver() {
    document.querySelectorAll('.modal-overlay .modal-close').forEach(function (x) {
        const tarjeta = x.closest('.modal-card');
        if (!tarjeta || tarjeta.querySelector('.btn-volver') || tarjeta.textContent.indexOf('← Volver') !== -1) return;
        const fila = document.createElement('div');
        fila.className = 'volver-fila';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-secondary btn-sm btn-volver';
        b.textContent = '← Volver';
        b.onclick = function () { x.click(); };
        fila.appendChild(b);
        tarjeta.insertBefore(fila, tarjeta.firstChild);
    });
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', agregarBotonesVolver); else agregarBotonesVolver();
}
