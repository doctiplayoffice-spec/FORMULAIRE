// Firebase SDK 10+ ES Module imports
import { getFirestore, collection, addDoc, getDocs, query, orderBy, serverTimestamp, doc, runTransaction } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";

// TODO: Remplacez cette configuration par les clés de votre propre projet Firebase.
const firebaseConfig = {
    apiKey: "VOTRE_API_KEY",
    authDomain: "VOTRE_AUTH_DOMAIN",
    projectId: "VOTRE_PROJECT_ID",
    storageBucket: "VOTRE_STORAGE_BUCKET",
    messagingSenderId: "VOTRE_MESSAGING_SENDER_ID",
    appId: "VOTRE_APP_ID"
};

// Initialiser Firebase
const app = initializeApp(firebaseConfig);

// Initialiser Firestore
const db = getFirestore(app);

// --- Core Clinical Scoring Logic (EPIC-26 based) for Analytics Compiler ---
function parseScoreValue(val, maxVal = 5) {
    if (!val) return 50;
    if (val === 'rarely') return 90;
    const num = parseFloat(val);
    if (isNaN(num)) return 50;
    
    if (maxVal === 5) {
        return ((num - 1) / 4) * 100;
    } else if (maxVal === '5_inverse') {
        return ((5 - num) / 4) * 100;
    } else if (maxVal === 3) {
        return ((2 - num) / 2) * 100;
    } else if (maxVal === '4_grid') {
        return ((4 - num) / 4) * 100;
    }
    return 50;
}

function calculateClinicalScores(sub) {
    const u = sub.urinaryStatus || {};
    const uGrid = u.urinaryProblemsGrid || {};
    const urinaryItems = [
        parseScoreValue(u.urinaryLeak, 5),
        parseScoreValue(u.bloodInUrine, 5),
        parseScoreValue(u.painDuringUrination, 5),
        parseScoreValue(u.urinaryControl, '5_inverse'),
        parseScoreValue(u.padsNeeded, 3),
        parseScoreValue(u.urinaryGeneralBother, '5_inverse'),
        parseScoreValue(uGrid.drip, '4_grid'),
        parseScoreValue(uGrid.pain, '4_grid'),
        parseScoreValue(uGrid.blood, '4_grid'),
        parseScoreValue(uGrid.weak_stream, '4_grid'),
        parseScoreValue(uGrid.nocturia, '4_grid'),
        parseScoreValue(uGrid.frequency, '4_grid')
    ];
    const avgUrinary = Math.round(urinaryItems.reduce((a, b) => a + b, 0) / urinaryItems.length);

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

    const qol = Math.round((avgUrinary + avgBowel + avgSexual + avgHormonal) / 4);

    let severity = 'mild';
    if (qol < 40) severity = 'severe';
    else if (qol <= 70) severity = 'moderate';

    return { urinary: avgUrinary, bowel: avgBowel, sexual: avgSexual, hormonal: avgHormonal, qol, severity };
}

/**
 * Met à jour les statistiques globales journalières dans 'daily_analytics'
 * @param {Object} data - La soumission brute du patient
 * @returns {Promise<void>}
 */
export async function updateDailyAnalytics(data) {
    const todayStr = data.metadata?.todayDate || new Date().toISOString().split('T')[0];
    const analysis = calculateClinicalScores(data);

    if (firebaseConfig.apiKey === "VOTRE_API_KEY") {
        // Mode simulation (LocalStorage)
        const currentSimStr = localStorage.getItem('simulated_daily_analytics') || '{}';
        const analyticsObj = JSON.parse(currentSimStr);

        let dayDoc = analyticsObj[todayStr];
        if (!dayDoc) {
            dayDoc = {
                date: todayStr,
                totalSubmissions: 0,
                avgQoL: 0,
                avgUrinary: 0,
                avgBowel: 0,
                avgSexual: 0,
                avgHormonal: 0,
                severities: { mild: 0, moderate: 0, severe: 0 }
            };
        }

        const newTotal = dayDoc.totalSubmissions + 1;
        dayDoc.avgQoL = Math.round((dayDoc.avgQoL * dayDoc.totalSubmissions + analysis.qol) / newTotal);
        dayDoc.avgUrinary = Math.round((dayDoc.avgUrinary * dayDoc.totalSubmissions + analysis.urinary) / newTotal);
        dayDoc.avgBowel = Math.round((dayDoc.avgBowel * dayDoc.totalSubmissions + analysis.bowel) / newTotal);
        dayDoc.avgSexual = Math.round((dayDoc.avgSexual * dayDoc.totalSubmissions + analysis.sexual) / newTotal);
        dayDoc.avgHormonal = Math.round((dayDoc.avgHormonal * dayDoc.totalSubmissions + analysis.hormonal) / newTotal);
        dayDoc.totalSubmissions = newTotal;
        dayDoc.severities[analysis.severity] = (dayDoc.severities[analysis.severity] || 0) + 1;

        analyticsObj[todayStr] = dayDoc;
        localStorage.setItem('simulated_daily_analytics', JSON.stringify(analyticsObj));
        console.log("Analytics simulées quotidiennes mises à jour :", dayDoc);
        return;
    }

    // Mode réel Firestore (via Transaction atomique)
    const analyticsDocRef = doc(db, "daily_analytics", todayStr);
    try {
        await runTransaction(db, async (transaction) => {
            const sfDoc = await transaction.get(analyticsDocRef);
            let dayDoc;
            if (!sfDoc.exists()) {
                dayDoc = {
                    date: todayStr,
                    totalSubmissions: 1,
                    avgQoL: analysis.qol,
                    avgUrinary: analysis.urinary,
                    avgBowel: analysis.bowel,
                    avgSexual: analysis.sexual,
                    avgHormonal: analysis.hormonal,
                    severities: { mild: 0, moderate: 0, severe: 0 },
                    lastUpdated: new Date()
                };
                dayDoc.severities[analysis.severity] = 1;
            } else {
                const currentData = sfDoc.data();
                const newTotal = currentData.totalSubmissions + 1;
                const severities = currentData.severities || { mild: 0, moderate: 0, severe: 0 };
                
                dayDoc = {
                    date: todayStr,
                    totalSubmissions: newTotal,
                    avgQoL: Math.round((currentData.avgQoL * currentData.totalSubmissions + analysis.qol) / newTotal),
                    avgUrinary: Math.round((currentData.avgUrinary * currentData.totalSubmissions + analysis.urinary) / newTotal),
                    avgBowel: Math.round((currentData.avgBowel * currentData.totalSubmissions + analysis.bowel) / newTotal),
                    avgSexual: Math.round((currentData.avgSexual * currentData.totalSubmissions + analysis.sexual) / newTotal),
                    avgHormonal: Math.round((currentData.avgHormonal * currentData.totalSubmissions + analysis.hormonal) / newTotal),
                    severities: {
                        mild: severities.mild + (analysis.severity === 'mild' ? 1 : 0),
                        moderate: severities.moderate + (analysis.severity === 'moderate' ? 1 : 0),
                        severe: severities.severe + (analysis.severity === 'severe' ? 1 : 0)
                    },
                    lastUpdated: new Date()
                };
            }
            transaction.set(analyticsDocRef, dayDoc);
        });
        console.log("Analytics quotidiennes Firestore mises à jour avec succès !");
    } catch (e) {
        console.error("Erreur de transaction daily_analytics :", e);
        throw e;
    }
}

/**
 * Récupère les rapports analytiques quotidiens de 'daily_analytics'
 * @returns {Promise<Array>}
 */
export async function getDailyAnalytics() {
    if (firebaseConfig.apiKey === "VOTRE_API_KEY") {
        // Simulation locale
        const currentSimStr = localStorage.getItem('simulated_daily_analytics') || '{}';
        const analyticsObj = JSON.parse(currentSimStr);
        const list = Object.values(analyticsObj);
        
        if (list.length === 0) {
            // Générer un historique mocké si vide
            const mockHistory = generateMockDailyHistory();
            localStorage.setItem('simulated_daily_analytics', JSON.stringify(mockHistory));
            return Object.values(mockHistory).sort((a, b) => new Date(a.date) - new Date(b.date));
        }
        return list.sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    try {
        const q = query(collection(db, "daily_analytics"), orderBy("date", "asc"));
        const querySnapshot = await getDocs(q);
        const list = [];
        querySnapshot.forEach((doc) => {
            list.push(doc.data());
        });
        return list;
    } catch (error) {
        console.error("Erreur récupération daily_analytics :", error);
        throw error;
    }
}

/**
 * Sauvegarde une soumission de formulaire dans la collection Firestore "reponses"
 * @param {Object} data - Les données saisies par l'utilisateur
 * @returns {Promise<string>} - L'identifiant du document créé
 */
export async function saveSubmission(data) {
    try {
        let subId;
        if (firebaseConfig.apiKey === "VOTRE_API_KEY") {
            console.warn("Firebase n'est pas encore configuré. Simulation de l'enregistrement...");
            subId = await new Promise((resolve) => {
                setTimeout(() => {
                    const existing = localStorage.getItem('simulated_submissions') || '[]';
                    const submissions = JSON.parse(existing);
                    const newSub = {
                        id: `sim_id_${Date.now()}`,
                        submittedAt: new Date().toISOString(),
                        ...data
                    };
                    submissions.push(newSub);
                    localStorage.setItem('simulated_submissions', JSON.stringify(submissions));
                    resolve(newSub.id);
                }, 800);
            });
        } else {
            const docRef = await addDoc(collection(db, "reponses"), {
                ...data,
                submittedAt: serverTimestamp()
            });
            subId = docRef.id;
            console.log("Document enregistré avec succès sous l'ID : ", subId);
        }

        // Déclencher la compilation analytique quotidienne
        await updateDailyAnalytics(data);
        return subId;
    } catch (error) {
        console.error("Erreur lors du saveSubmission : ", error);
        throw error;
    }
}

/**
 * Récupère les soumissions depuis Firestore ou retourne des données simulées
 * @returns {Promise<Array>} - Tableau des soumissions triées par date décroissante
 */
export async function getSubmissions() {
    try {
        if (firebaseConfig.apiKey === "VOTRE_API_KEY") {
            const localSimStr = localStorage.getItem('simulated_submissions');
            let localSim = [];
            if (localSimStr) {
                try {
                    localSim = JSON.parse(localSimStr).map(sub => ({
                        ...sub,
                        submittedAt: new Date(sub.submittedAt)
                    }));
                } catch (e) {
                    console.error("Error parsing simulated submissions", e);
                }
            }
            const baseMock = getMockSubmissions();
            return [...localSim, ...baseMock].sort((a, b) => b.submittedAt - a.submittedAt);
        }
        
        const q = query(collection(db, "reponses"), orderBy("submittedAt", "desc"));
        const querySnapshot = await getDocs(q);
        const submissions = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            const date = data.submittedAt ? data.submittedAt.toDate() : new Date();
            submissions.push({ id: doc.id, ...data, submittedAt: date });
        });
        return submissions;
    } catch (error) {
        console.error("Erreur getSubmissions : ", error);
        throw error;
    }
}

function generateMockDailyHistory() {
    const history = {};
    for (let i = 14; i >= 0; i--) {
        const dateObj = new Date();
        dateObj.setDate(dateObj.getDate() - i);
        const dateStr = dateObj.toISOString().split('T')[0];
        
        // Simuler des variations de scores
        const randomFactor = Math.sin(i) * 10;
        history[dateStr] = {
            date: dateStr,
            totalSubmissions: 3 + (i % 3),
            avgQoL: Math.round(65 + randomFactor),
            avgUrinary: Math.round(70 + randomFactor * 0.8),
            avgBowel: Math.round(80 + randomFactor * 0.5),
            avgSexual: Math.round(45 + randomFactor * 1.5),
            avgHormonal: Math.round(68 + randomFactor * 0.7),
            severities: {
                mild: 1 + (i % 2),
                moderate: 1 + (i % 3),
                severe: (i % 5 === 0) ? 1 : 0
            }
        };
    }
    return history;
}

function getMockSubmissions() {
    const names = [
        "أحمد المنصوري", "مصطفى العلمي", "رشيد بناني", "عبد القادر التازي", 
        "محمد السلاوي", "حسن الفاسي", "عمر الخطابي", "خالد الناصري"
    ];
    const birthDates = ["1948-05-12", "1953-11-23", "1950-02-15", "1946-08-30", "1955-04-05", "1952-10-18", "1949-01-27", "1951-07-09"];
    const submissions = [];
    for (let i = 0; i < names.length; i++) {
        const submissionDate = new Date();
        submissionDate.setDate(submissionDate.getDate() - i * 2);
        submissions.push({
            id: `mock_id_${10000 + i}`,
            submittedAt: submissionDate,
            metadata: {
                todayDate: submissionDate.toISOString().split('T')[0],
                fullName: names[i],
                birthDate: birthDates[i]
            },
            urinaryStatus: {
                urinaryLeak: (i % 3 === 0) ? "2" : "5",
                bloodInUrine: (i % 4 === 0) ? "3" : "5",
                painDuringUrination: (i % 5 === 0) ? "3" : "5",
                urinaryControl: (i % 3 === 0) ? "3" : "1",
                padsNeeded: (i % 3 === 0) ? "1" : "0",
                urinaryProblemsGrid: { drip: "0", pain: "0", blood: "0", weak_stream: "0", nocturia: "0", frequency: "0" },
                urinaryGeneralBother: (i % 3 === 0) ? "3" : "1"
            },
            bowelHabits: {
                bowelUrgency: (i % 4 === 0) ? "2" : "5",
                bowelLeak: "5",
                diarrhea: "5",
                bloodInStool: "5",
                painfulBowel: "5",
                bowelFrequency: "2",
                abdominalPain: "5",
                bowelProblemsGrid: { urgency: "0", leak: "0", blood: "0", pain: "0", frequency: "0" },
                bowelGeneralBother: "1"
            },
            sexualAbility: {
                sexualRatingsGrid: { ability: (i % 2 === 0) ? "2" : "4", satisfaction: (i % 2 === 0) ? "2" : "4" },
                erectionQuality: (i % 2 === 0) ? "2" : "4",
                erectionFrequency: (i % 2 === 0) ? "2" : "4",
                morningErection: (i % 2 === 0) ? "2" : "4",
                sexualActivity: (i % 2 === 0) ? "1" : "3",
                intercourse: (i % 2 === 0) ? "1" : "3",
                sexualFunctionOverall: (i % 2 === 0) ? "3" : "1",
                sexualProblemsGrid: { erection: "0", orgasm: "0", desire: "0" },
                sexualGeneralBother: (i % 2 === 0) ? "3" : "1"
            },
            hormonalStatusAndSatisfaction: {
                hotFlashes: "5",
                breastPain: "5",
                depression: "5",
                lowEnergy: (i % 3 === 0) ? "3" : "5",
                weightChange: "5",
                hormonalProblemsGrid: { flashes: "0", breasts: "0", mood: "0", energy: "0" },
                treatmentSatisfaction: "1"
            }
        });
    }
    return submissions;
}
