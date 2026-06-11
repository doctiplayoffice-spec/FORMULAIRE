import { getSubmissions } from './firebase-config.js';

document.addEventListener('DOMContentLoaded', () => {
    // --- State Variables ---
    let submissionsList = [];
    let trendChart = null;
    let distributionChart = null;

    // --- DOM Elements ---
    const kpiTotalPatients = document.getElementById('kpiTotalPatients');
    const kpiAvgQoL = document.getElementById('kpiAvgQoL');
    const kpiAvgUrinary = document.getElementById('kpiAvgUrinary');
    const kpiAvgSexual = document.getElementById('kpiAvgSexual');
    
    const tableBody = document.getElementById('tableBody');
    const searchInput = document.getElementById('searchInput');
    const filterSeverity = document.getElementById('filterSeverity');
    const btnRefresh = document.getElementById('btnRefresh');

    // Drawer Elements
    const drawerPanel = document.getElementById('drawerPanel');
    const drawerBackdrop = document.getElementById('drawerBackdrop');
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');
    const drawerPatientName = document.getElementById('drawerPatientName');
    const drawerPatientMeta = document.getElementById('drawerPatientMeta');
    const drawerContent = document.getElementById('drawerContent');

    // --- Core Clinical Scoring Logic (EPIC-26 based) ---
    function parseScoreValue(val, maxVal = 5) {
        if (!val) return 50; // default medium if missing
        if (val === 'rarely') return 90; // high health percentage
        const num = parseFloat(val);
        if (isNaN(num)) return 50;
        
        // Return percentage (0-100) where 100 is excellent health/no symptoms
        if (maxVal === 5) {
            // For 1-5 scales where 5 is best (e.g. no leak, no pain)
            return ((num - 1) / 4) * 100;
        } else if (maxVal === '5_inverse') {
            // For 1-5 scales where 1 is best (e.g. general bother)
            return ((5 - num) / 4) * 100;
        } else if (maxVal === 3) {
            // For 0-2 scales (e.g. pads)
            return ((2 - num) / 2) * 100;
        } else if (maxVal === '4_grid') {
            // For grid questions 0-4 where 0 (no problem) is best
            return ((4 - num) / 4) * 100;
        }
        return 50;
    }

    function calculateClinicalScores(sub) {
        // --- 1. Urinary Score (0-100) ---
        const u = sub.urinaryStatus || {};
        const uGrid = u.urinaryProblemsGrid || {};
        
        const urinaryItems = [
            parseScoreValue(u.urinaryLeak, 5),
            parseScoreValue(u.bloodInUrine, 5),
            parseScoreValue(u.painDuringUrination, 5),
            parseScoreValue(u.urinaryControl, '5_inverse'), // 1 is best
            parseScoreValue(u.padsNeeded, 3), // 0 pads is 100%
            parseScoreValue(u.urinaryGeneralBother, '5_inverse'), // 1 is best
            parseScoreValue(uGrid.drip, '4_grid'),
            parseScoreValue(uGrid.pain, '4_grid'),
            parseScoreValue(uGrid.blood, '4_grid'),
            parseScoreValue(uGrid.weak_stream, '4_grid'),
            parseScoreValue(uGrid.nocturia, '4_grid'),
            parseScoreValue(uGrid.frequency, '4_grid')
        ];
        const avgUrinary = Math.round(urinaryItems.reduce((a, b) => a + b, 0) / urinaryItems.length);

        // --- 2. Bowel Score (0-100) ---
        const b = sub.bowelHabits || {};
        const bGrid = b.bowelProblemsGrid || {};
        const bowelItems = [
            parseScoreValue(b.bowelUrgency, 5),
            parseScoreValue(b.bowelLeak, 5),
            parseScoreValue(b.diarrhea, 5),
            parseScoreValue(b.bloodInStool, 5),
            parseScoreValue(b.painfulBowel, 5),
            parseScoreValue(b.bowelFrequency, 5),
            parseScoreValue(b.abdominalPain, 5),
            parseScoreValue(b.bowelGeneralBother, '5_inverse'),
            parseScoreValue(bGrid.urgency, '4_grid'),
            parseScoreValue(bGrid.leak, '4_grid'),
            parseScoreValue(bGrid.blood, '4_grid'),
            parseScoreValue(bGrid.pain, '4_grid'),
            parseScoreValue(bGrid.frequency, '4_grid')
        ];
        const avgBowel = Math.round(bowelItems.reduce((a, b) => a + b, 0) / bowelItems.length);

        // --- 3. Sexual Score (0-100) ---
        const s = sub.sexualAbility || {};
        const sRatings = s.sexualRatingsGrid || {};
        const sProblems = s.sexualProblemsGrid || {};
        const sexualItems = [
            parseScoreValue(sRatings.ability, 5),
            parseScoreValue(sRatings.satisfaction, 5),
            parseScoreValue(s.erectionQuality, 5),
            parseScoreValue(s.erectionFrequency, 5),
            parseScoreValue(s.morningErection, 5),
            parseScoreValue(s.sexualActivity, 5),
            parseScoreValue(s.intercourse, 5),
            parseScoreValue(s.sexualFunctionOverall, '5_inverse'),
            parseScoreValue(s.sexualGeneralBother, '5_inverse'),
            parseScoreValue(sProblems.erection, '4_grid'),
            parseScoreValue(sProblems.orgasm, '4_grid'),
            parseScoreValue(sProblems.desire, '4_grid')
        ];
        const avgSexual = Math.round(sexualItems.reduce((a, b) => a + b, 0) / sexualItems.length);

        // --- 4. Hormonal Score (0-100) ---
        const h = sub.hormonalStatusAndSatisfaction || {};
        const hGrid = h.hormonalProblemsGrid || {};
        const hormonalItems = [
            parseScoreValue(h.hotFlashes, 5),
            parseScoreValue(h.breastPain, 5),
            parseScoreValue(h.depression, 5),
            parseScoreValue(h.lowEnergy, 5),
            parseScoreValue(h.weightChange, 5),
            parseScoreValue(h.treatmentSatisfaction, '5_inverse'),
            parseScoreValue(hGrid.flashes, '4_grid'),
            parseScoreValue(hGrid.breasts, '4_grid'),
            parseScoreValue(hGrid.mood, '4_grid'),
            parseScoreValue(hGrid.energy, '4_grid')
        ];
        const avgHormonal = Math.round(hormonalItems.reduce((a, b) => a + b, 0) / hormonalItems.length);

        // QoL Index is the average of the 4 clinical sub-scores
        const qolIndex = Math.round((avgUrinary + avgBowel + avgSexual + avgHormonal) / 4);

        // Map severity label
        let severity = 'Léger';
        let severityClass = 'success';
        if (qolIndex < 40) {
            severity = 'Sévère';
            severityClass = 'danger';
        } else if (qolIndex <= 70) {
            severity = 'Modéré';
            severityClass = 'warning';
        }

        return {
            urinary: avgUrinary,
            bowel: avgBowel,
            sexual: avgSexual,
            hormonal: avgHormonal,
            qol: qolIndex,
            severity,
            severityClass
        };
    }

    // --- Format Date to Localized String ---
    function formatDate(date) {
        if (!date) return '-';
        const jsDate = new Date(date);
        return jsDate.toLocaleDateString('fr-FR', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // --- Load Data from Firebase ---
    async function loadDashboardData() {
        try {
            // Animate refresh button
            btnRefresh.classList.add('loading');
            btnRefresh.disabled = true;
            
            const rawSubmissions = await getSubmissions();
            submissionsList = rawSubmissions.map(sub => {
                const analysis = calculateClinicalScores(sub);
                return {
                    ...sub,
                    analysis
                };
            });

            updateKPIs();
            renderTable();
            renderCharts();
        } catch (e) {
            console.error('Error loading dashboard data:', e);
            alert("Erreur lors de la récupération des données. Veuillez vérifier votre connexion.");
        } finally {
            btnRefresh.classList.remove('loading');
            btnRefresh.disabled = false;
        }
    }

    // --- Update KPI Metric Cards ---
    function updateKPIs() {
        if (submissionsList.length === 0) return;
        
        kpiTotalPatients.textContent = submissionsList.length;
        
        const sumQoL = submissionsList.reduce((acc, sub) => acc + sub.analysis.qol, 0);
        kpiAvgQoL.textContent = `${Math.round(sumQoL / submissionsList.length)}%`;

        const sumUrinary = submissionsList.reduce((acc, sub) => acc + sub.analysis.urinary, 0);
        kpiAvgUrinary.textContent = `${Math.round(sumUrinary / submissionsList.length)}%`;

        const sumSexual = submissionsList.reduce((acc, sub) => acc + sub.analysis.sexual, 0);
        kpiAvgSexual.textContent = `${Math.round(sumSexual / submissionsList.length)}%`;
    }

    // --- Render Patient Submissions Table ---
    function renderTable() {
        const query = searchInput.value.toLowerCase().trim();
        const severityFilter = filterSeverity.value;

        const filtered = submissionsList.filter(sub => {
            const name = (sub.metadata.fullName || '').toLowerCase();
            const matchesSearch = name.includes(query);
            
            let matchesSeverity = true;
            if (severityFilter === 'mild') matchesSeverity = sub.analysis.qol > 70;
            else if (severityFilter === 'moderate') matchesSeverity = sub.analysis.qol >= 40 && sub.analysis.qol <= 70;
            else if (severityFilter === 'severe') matchesSeverity = sub.analysis.qol < 40;

            return matchesSearch && matchesSeverity;
        });

        tableBody.innerHTML = '';

        if (filtered.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 32px; color: var(--text-muted);">Aucune donnée correspondante.</td></tr>`;
            return;
        }

        filtered.forEach(sub => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <div class="patient-cell">
                        <div class="patient-avatar">${(sub.metadata.fullName || '익').substring(0, 2)}</div>
                        <span class="patient-name">${sub.metadata.fullName || 'Anonyme'}</span>
                    </div>
                </td>
                <td>${sub.metadata.birthDate || '-'}</td>
                <td>${formatDate(sub.submittedAt)}</td>
                <td><strong>${sub.analysis.urinary}%</strong></td>
                <td><strong>${sub.analysis.bowel}%</strong></td>
                <td><strong>${sub.analysis.sexual}%</strong></td>
                <td><strong style="color: var(--primary);">${sub.analysis.qol}%</strong></td>
                <td><span class="badge ${sub.analysis.severityClass}">${sub.analysis.severity}</span></td>
                <td><button class="btn-view-details">Détails</button></td>
            `;

            tr.addEventListener('click', () => openPatientDrawer(sub));
            tableBody.appendChild(tr);
        });
    }

    // --- Render Charts (Chart.js) ---
    function renderCharts() {
        if (submissionsList.length === 0) return;

        // Group data chronologically for trend chart
        const sortedChrono = [...submissionsList].sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));
        const labels = sortedChrono.map(sub => new Date(sub.submittedAt).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' }));
        const qolData = sortedChrono.map(sub => sub.analysis.qol);
        const urinaryData = sortedChrono.map(sub => sub.analysis.urinary);
        const sexualData = sortedChrono.map(sub => sub.analysis.sexual);

        // 1. Trend Line Chart
        if (trendChart) trendChart.destroy();
        const ctxTrend = document.getElementById('trendChart').getContext('2d');
        trendChart = new Chart(ctxTrend, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: 'QoL Index',
                        data: qolData,
                        borderColor: '#0f62fe',
                        backgroundColor: 'rgba(15, 98, 254, 0.05)',
                        tension: 0.3,
                        fill: true,
                        borderWidth: 3
                    },
                    {
                        label: 'Score Urinaire',
                        data: urinaryData,
                        borderColor: '#f4b400',
                        tension: 0.3,
                        borderWidth: 2,
                        borderDash: [5, 5]
                    },
                    {
                        label: 'Score Sexuel',
                        data: sexualData,
                        borderColor: '#8a3ffc',
                        tension: 0.3,
                        borderWidth: 2,
                        borderDash: [3, 3]
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'top', labels: { boxWidth: 12, font: { family: 'Plus Jakarta Sans', weight: 600 } } }
                },
                scales: {
                    y: { min: 0, max: 100, ticks: { callback: value => `${value}%` } }
                }
            }
        });

        // 2. Severity Distribution Bar Chart
        let mildCount = 0;
        let moderateCount = 0;
        let severeCount = 0;
        submissionsList.forEach(sub => {
            if (sub.analysis.qol > 70) mildCount++;
            else if (sub.analysis.qol >= 40) moderateCount++;
            else severeCount++;
        });

        if (distributionChart) distributionChart.destroy();
        const ctxDist = document.getElementById('distributionChart').getContext('2d');
        distributionChart = new Chart(ctxDist, {
            type: 'doughnut',
            data: {
                labels: ['Léger (>70%)', 'Modéré (40-70%)', 'Sévère (<40%)'],
                datasets: [{
                    data: [mildCount, moderateCount, severeCount],
                    backgroundColor: ['#0f9d58', '#f4b400', '#db4437'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: 'Plus Jakarta Sans', weight: 600 } } }
                }
            }
        });
    }

    // --- Open Detail Slide-out Drawer ---
    function openPatientDrawer(sub) {
        drawerPatientName.textContent = sub.metadata.fullName || 'Anonyme';
        drawerPatientMeta.textContent = `Né le : ${sub.metadata.birthDate || '-'} | Soumis le : ${formatDate(sub.submittedAt)}`;
        
        // Build detailed question report
        const u = sub.urinaryStatus || {};
        const b = sub.bowelHabits || {};
        const s = sub.sexualAbility || {};
        const h = sub.hormonalStatusAndSatisfaction || {};

        // Helper to format option value nicely
        function getReadableResponse(val) {
            if (!val) return 'Non répondu';
            if (val === 'rarely') return 'Négligeable / Rare (نادرًا)';
            if (val === '5') return 'Très bien / Aucun symptôme (5)';
            if (val === '0') return 'Aucun (0)';
            return `Niveau ${val}`;
        }

        drawerContent.innerHTML = `
            <!-- Score Overview Summary -->
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
                <div class="drawer-section" style="text-align: center; border-left: 4px solid var(--primary);">
                    <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Index Global QoL</span>
                    <h2 style="font-size: 32px; font-weight: 800; color: var(--primary); margin-top: 4px;">${sub.analysis.qol}%</h2>
                </div>
                <div class="drawer-section" style="text-align: center; border-left: 4px solid var(--success);">
                    <span style="font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Statut Sévérité</span>
                    <h2 style="font-size: 20px; font-weight: 800; color: var(--text-primary); margin-top: 10px;">
                        <span class="badge ${sub.analysis.severityClass}">${sub.analysis.severity}</span>
                    </h2>
                </div>
            </div>

            <!-- Category Card: Urinary -->
            <div class="drawer-section">
                <div class="drawer-section-header">
                    <span class="drawer-section-title"><i class="fa-solid fa-droplet" style="color: var(--primary); margin-right: 8px;"></i> Statut Urinaire</span>
                    <span class="drawer-section-score" style="color: var(--primary);">${sub.analysis.urinary}%</span>
                </div>
                <div class="detail-item-list">
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة سال منك البول بال ما تحس؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Pertes involontaires</span>
                            </div>
                            <span class="detail-val-badge badge ${u.urinaryLeak === '5' || u.urinaryLeak === 'rarely' ? 'success' : 'warning'}">${getReadableResponse(u.urinaryLeak)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة بلتي الدم؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Hématurie</span>
                            </div>
                            <span class="detail-val-badge badge ${u.bloodInUrine === '5' || u.bloodInUrine === 'rarely' ? 'success' : 'danger'}">${getReadableResponse(u.bloodInUrine)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة جاك الحريق وال الحرقة فاش كنتي كتبول؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Dysurie</span>
                            </div>
                            <span class="detail-val-badge badge ${u.painDuringUrination === '5' || u.painDuringUrination === 'rarely' ? 'success' : 'warning'}">${getReadableResponse(u.painDuringUrination)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شنو هي الحالة لي كتوصف التحكم ديالك فالبول؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Contrôle urinaire</span>
                            </div>
                            <span class="detail-val-badge badge ${u.urinaryControl === '1' ? 'success' : 'warning'}">${getReadableResponse(u.urinaryControl)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Category Card: Bowel -->
            <div class="drawer-section">
                <div class="drawer-section-header">
                    <span class="drawer-section-title"><i class="fa-solid fa-droplet-slash" style="color: #0f9d58; margin-right: 8px;"></i> Habitudes Intestinales</span>
                    <span class="drawer-section-score" style="color: #0f9d58;">${sub.analysis.bowel}%</span>
                </div>
                <div class="detail-item-list">
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة حسيتي بالزربة باش تمشي للطواليت؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Urgence défécation</span>
                            </div>
                            <span class="detail-val-badge badge ${b.bowelUrgency === '5' ? 'success' : 'warning'}">${getReadableResponse(b.bowelUrgency)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة سال منك الخروج بلا ما تحس؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Incontinence fécale</span>
                            </div>
                            <span class="detail-val-badge badge ${b.bowelLeak === '5' ? 'success' : 'danger'}">${getReadableResponse(b.bowelLeak)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة حسيتي بالحريق فالمخرج ديالك؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Douleurs rectales</span>
                            </div>
                            <span class="detail-val-badge badge ${b.painfulBowel === '5' ? 'success' : 'warning'}">${getReadableResponse(b.painfulBowel)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Category Card: Sexual -->
            <div class="drawer-section">
                <div class="drawer-section-header">
                    <span class="drawer-section-title"><i class="fa-solid fa-bed" style="color: #8a3ffc; margin-right: 8px;"></i> Fonction Sexuelle</span>
                    <span class="drawer-section-score" style="color: #8a3ffc;">${sub.analysis.sexual}%</span>
                </div>
                <div class="detail-item-list">
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">كيفاش كتقيم القدرة الجنسية ديالك؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Capacité sexuelle générale</span>
                            </div>
                            <span class="detail-val-badge badge ${s.sexualRatingsGrid?.ability === '4' || s.sexualRatingsGrid?.ability === '5' ? 'success' : 'warning'}">${getReadableResponse(s.sexualRatingsGrid?.ability)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">كيفاش كتقيم جودة الانتصاب؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Qualité de l'érection</span>
                            </div>
                            <span class="detail-val-badge badge ${s.erectionQuality === '4' || s.erectionQuality === '5' ? 'success' : 'warning'}">${getReadableResponse(s.erectionQuality)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال من مرة جاك الانتصاب فاش كتفيق الصباح؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Érections matinales</span>
                            </div>
                            <span class="detail-val-badge badge ${s.morningErection === '4' || s.morningErection === '5' ? 'success' : 'warning'}">${getReadableResponse(s.morningErection)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Category Card: Hormonal -->
            <div class="drawer-section">
                <div class="drawer-section-header">
                    <span class="drawer-section-title"><i class="fa-solid fa-temperature-half" style="color: #ff5e00; margin-right: 8px;"></i> Statut Hormonal</span>
                    <span class="drawer-section-score" style="color: #ff5e00;">${sub.analysis.hormonal}%</span>
                </div>
                <div class="detail-item-list">
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال حسيتي بنوبات السخونية (Hot flashes)؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Bouffées de chaleur</span>
                            </div>
                            <span class="detail-val-badge badge ${h.hotFlashes === '5' ? 'success' : 'warning'}">${getReadableResponse(h.hotFlashes)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال حسيتي بالاكتئاب وال حزن؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Dépression / Tristesse</span>
                            </div>
                            <span class="detail-val-badge badge ${h.depression === '5' ? 'success' : 'warning'}">${getReadableResponse(h.depression)}</span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <div class="detail-q-row">
                            <div class="question-text-group" style="display: flex; flex-direction: column; gap: 4px; text-align: right; flex-grow: 1;">
                                <span class="arabic-q" style="font-size: 13px; font-weight: 700; color: var(--text-primary); direction: rtl;">شحال حسيتي بنقص الطاقة والحيوية؟</span>
                                <span class="french-q" style="font-size: 11px; font-weight: 600; color: var(--text-muted); direction: ltr;">Fatigue / Manque d'énergie</span>
                            </div>
                            <span class="detail-val-badge badge ${h.lowEnergy === '5' ? 'success' : 'warning'}">${getReadableResponse(h.lowEnergy)}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        drawerPanel.classList.add('active');
        drawerBackdrop.classList.add('active');
    }

    function closePatientDrawer() {
        drawerPanel.classList.remove('active');
        drawerBackdrop.classList.remove('active');
    }

    // --- Event Listeners ---
    btnCloseDrawer.addEventListener('click', closePatientDrawer);
    drawerBackdrop.addEventListener('click', closePatientDrawer);

    searchInput.addEventListener('input', renderTable);
    filterSeverity.addEventListener('change', renderTable);
    btnRefresh.addEventListener('click', loadDashboardData);

    // --- Init Load ---
    loadDashboardData();
});
