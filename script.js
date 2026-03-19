// Configuração das Regiões e Cores (Inspirado no mapa da imagem)
const regionColors = {
    '1': '#8bc34a', // Norte (Verde)
    '2': '#03a9f4', // Nordeste (Azul)
    '3': '#ff9800', // Sudeste (Laranja)
    '4': '#e53935', // Sul (Vermelho)
    '5': '#ffeb3b'  // Centro-Oeste (Amarelo)
};

const regionMapBySigla = {
    'AC': '1', 'AP': '1', 'AM': '1', 'PA': '1', 'RO': '1', 'RR': '1', 'TO': '1',
    'AL': '2', 'BA': '2', 'CE': '2', 'MA': '2', 'PB': '2', 'PE': '2', 'PI': '2', 'RN': '2', 'SE': '2',
    'ES': '3', 'MG': '3', 'RJ': '3', 'SP': '3',
    'PR': '4', 'RS': '4', 'SC': '4',
    'DF': '5', 'GO': '5', 'MT': '5', 'MS': '5'
};

// Iniciar Mapa (Focado no Brasil)
const map = L.map('map', {
    zoomControl: true,
    minZoom: 4,
    maxZoom: 10
}).setView([-15.7801, -47.9292], 4);

L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 19
}).addTo(map);

let hospitalData = [];

// Carregamento paralelo para garantir que temos os dados dos hospitais antes de colorir o mapa
Promise.all([
    fetch('https://raw.githubusercontent.com/codeforamerica/click_that_hood/master/public/data/brazil-states.geojson').then(res => res.json()),
    fetch('dados_hospitais.json?v=' + new Date().getTime()).then(res => res.json())
]).then(([geoData, hospData]) => {
    hospitalData = hospData;
    const hospUFs = new Set(hospitalData.map(h => h.uf));

    L.geoJSON(geoData, {
        style: function (feature) {
            let uf = feature.properties.sigla;
            let regionCode = regionMapBySigla[uf] || '1';

            // Destaque apenas nos estados que possuem hospitais
            let hasHospital = hospUFs.has(uf);
            let fillColor = hasHospital ? (regionColors[regionCode] || '#cccccc') : '#e2e8f0';

            return {
                fillColor: fillColor,
                weight: 1.5,
                opacity: 1,
                color: '#1e293b', // Borda mais escura e visível
                fillOpacity: hasHospital ? 0.95 : 0.4
            };
        }
    }).addTo(map);

    plotHospitals();
}).catch(err => console.error("Erro ao carregar os dados:", err));

function plotHospitals() {
    const markersLayer = L.markerClusterGroup({
        maxClusterRadius: 35, // Tighter cluster radius to allow small clumps to break apart earlier
        disableClusteringAtZoom: 9 // Show individual pins at high zoom even if close
    });

    hospitalData.forEach(hosp => {
        if (hosp.lat && hosp.lon && !isNaN(hosp.lat) && !isNaN(hosp.lon)) {

            // Corrigir contagem total de leitos
            let totalBeds = 0;
            if (hosp.leitos) {
                hosp.leitos.forEach(l => {
                    // Evitar somar linhas que já sejam "Total" caso o JSON tenha as exportado no futuro
                    if (l.Categoria !== 'Total') {
                        totalBeds += parseInt(l['Número de Leitos']) || 0;
                    }
                });
            }

            const marker = L.marker([parseFloat(hosp.lat), parseFloat(hosp.lon)]);

            marker.bindTooltip(`
                <div class="popup-title">${hosp.nome}</div>
                <div class="popup-beds">${totalBeds} leitos totais</div>
            `, {
                direction: 'top',
                className: 'custom-tooltip'
            });

            marker.on('click', () => {
                map.setView(marker.getLatLng(), Math.max(map.getZoom(), 8)); // zoom in slightly when clicked
                populatePanel(hosp, totalBeds);
            });

            markersLayer.addLayer(marker);
        }
    });

    map.addLayer(markersLayer);
}

const ui = {
    placeholder: document.getElementById('placeholder-message'),
    tabsNav: document.getElementById('tabs-nav'),
    tabsContent: document.getElementById('tab-contents'),
    title: document.getElementById('hospital-title'),
    subtitle: document.getElementById('hospital-subtitle')
};

function populatePanel(hosp, totalBeds) {
    ui.placeholder.style.display = 'none';
    ui.tabsNav.style.display = 'flex';
    ui.tabsContent.style.display = 'block';

    ui.title.textContent = hosp.nome;
    ui.subtitle.textContent = `CNES: ${hosp.cnes} | ${hosp.municipio} - ${hosp.uf}`;

    document.getElementById('val-hospital').textContent = hosp.nome;
    document.getElementById('val-cnes').textContent = hosp.cnes;
    document.getElementById('val-universidade').textContent = hosp.universidade;
    document.getElementById('val-uf').textContent = hosp.uf;
    document.getElementById('val-municipio').textContent = hosp.municipio;
    document.getElementById('val-regiao').textContent = hosp.regiao;
    document.getElementById('val-data').textContent = hosp.data_criacao;
    document.getElementById('val-fluxo').textContent = hosp.fluxo_clientela;

    const tbodyLeitos = document.getElementById('tbody-leitos');
    tbodyLeitos.innerHTML = '';
    hosp.leitos.forEach(l => {
        if (l.Categoria !== 'Total') {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${l.Categoria}</td>
                <td>${l.Subcategoria}</td>
                <td>${l['Número de Leitos']}</td>
            `;
            tbodyLeitos.appendChild(tr);
        }
    });
    // Append the Total Row at the bottom
    const trTotal = document.createElement('tr');
    trTotal.classList.add('row-total');
    trTotal.innerHTML = `
        <td>Total</td>
        <td></td>
        <td>${totalBeds}</td>
    `;
    tbodyLeitos.appendChild(trTotal);

    const tbodyEsp = document.getElementById('tbody-especialidades');
    tbodyEsp.innerHTML = '';
    hosp.especialidades.forEach(e => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${e.Especialidade}</td>
            <td>${e['Ambulatorial (SUS)']}</td>
            <td>${e['Hospitalar (SUS)']}</td>
        `;
        tbodyEsp.appendChild(tr);
    });

    const tbodyUrg = document.getElementById('tbody-urgencia');
    tbodyUrg.innerHTML = '';
    if (hosp.urgencia && hosp.urgencia.length > 0) {
        hosp.urgencia.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${u['Especialidades de Urgência/Emergência']}</td>`;
            tbodyUrg.appendChild(tr);
        });
    } else {
        tbodyUrg.innerHTML = '<tr><td style="color: #666; font-style: italic;">Sem especialidades de Urgência/Emergência cadastradas (Serviço 140)</td></tr>';
    }

    document.querySelectorAll('.tab-btn')[0].click();
}

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));

        const targetId = e.target.getAttribute('data-tab');
        e.target.classList.add('active');
        document.getElementById(targetId).classList.add('active');
    });
});
