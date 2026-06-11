// Firebase SDK 10+ ES Module imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// TODO: Remplacez cette configuration par les clés de votre propre projet Firebase.
// Vous trouverez ces clés dans les paramètres de votre projet sur la console Firebase.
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

/**
 * Sauvegarde une soumission de formulaire dans la collection Firestore "reponses"
 * @param {Object} data - Les données saisies par l'utilisateur
 * @returns {Promise<string>} - L'identifiant du document créé
 */
export async function saveSubmission(data) {
    try {
        // Si les clés de configuration par défaut sont restées identiques, on simule l'envoi pour éviter le blocage
        if (firebaseConfig.apiKey === "VOTRE_API_KEY") {
            console.warn("Firebase n'est pas encore configuré. Simulation de l'enregistrement en cours...");
            return new Promise((resolve) => {
                setTimeout(() => {
                    // Save to localStorage so that simulation persists across pages
                    const existing = localStorage.getItem('simulated_submissions') || '[]';
                    const submissions = JSON.parse(existing);
                    const newSub = {
                        id: `sim_id_${Date.now()}`,
                        submittedAt: new Date().toISOString(),
                        ...data
                    };
                    submissions.push(newSub);
                    localStorage.setItem('simulated_submissions', JSON.stringify(submissions));
                    console.log("Données simulées enregistrées :", newSub);
                    resolve(newSub.id);
                }, 1200);
            });
        }

        const docRef = await addDoc(collection(db, "reponses"), {
            ...data,
            submittedAt: serverTimestamp() // Ajoute la date et heure du serveur
        });
        
        console.log("Document enregistré avec succès sous l'ID: ", docRef.id);
        return docRef.id;
    } catch (error) {
        console.error("Erreur lors de l'ajout du document : ", error);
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
            console.warn("Firebase n'est pas configuré. Retour des données de simulation...");
            
            // Read simulated submissions from localStorage (if any)
            const localSimStr = localStorage.getItem('simulated_submissions');
            let localSim = [];
            if (localSimStr) {
                try {
                    localSim = JSON.parse(localSimStr).map(sub => ({
                        ...sub,
                        submittedAt: new Date(sub.submittedAt)
                    }));
                } catch (e) {
                    console.error("Error parsing simulated submissions from localStorage", e);
                }
            }
            
            const baseMock = getMockSubmissions();
            // Combine base mock and local simulated submissions, sort by date desc
            const all = [...localSim, ...baseMock].sort((a, b) => b.submittedAt - a.submittedAt);
            return all;
        }
        
        const q = query(collection(db, "reponses"), orderBy("submittedAt", "desc"));
        const querySnapshot = await getDocs(q);
        const submissions = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            // Convert serverTimestamp to JS Date if it exists
            const date = data.submittedAt ? data.submittedAt.toDate() : new Date();
            submissions.push({
                id: doc.id,
                ...data,
                submittedAt: date
            });
        });
        return submissions;
    } catch (error) {
        console.error("Erreur lors de la récupération des documents : ", error);
        throw error;
    }
}

/**
 * Génère des données de simulation réalistes pour tester le dashboard
 */
function getMockSubmissions() {
    const names = [
        "أحمد المنصوري", "مصطفى العلمي", "رشيد بناني", "عبد القادر التازي", 
        "محمد السلاوي", "حسن الفاسي", "عمر الخطابي", "خالد الناصري"
    ];
    const birthDates = ["1948-05-12", "1953-11-23", "1950-02-15", "1946-08-30", "1955-04-05", "1952-10-18", "1949-01-27", "1951-07-09"];
    
    // Generate dates over the last 14 days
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
                urinaryProblemsGrid: {
                    drip: (i % 3 === 0) ? "2" : "0",
                    pain: (i % 5 === 0) ? "2" : "0",
                    blood: (i % 4 === 0) ? "1" : "0",
                    weak_stream: (i % 2 === 0) ? "3" : "1",
                    nocturia: (i % 2 === 0) ? "3" : "1",
                    frequency: (i % 2 === 0) ? "2" : "1"
                },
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
                bowelProblemsGrid: {
                    urgency: "0",
                    leak: "0",
                    blood: "0",
                    pain: "0",
                    frequency: "0"
                },
                bowelGeneralBother: "1"
            },
            sexualAbility: {
                sexualRatingsGrid: {
                    ability: (i % 2 === 0) ? "2" : "4",
                    satisfaction: (i % 2 === 0) ? "2" : "4"
                },
                erectionQuality: (i % 2 === 0) ? "2" : "4",
                erectionFrequency: (i % 2 === 0) ? "2" : "4",
                morningErection: (i % 2 === 0) ? "2" : "4",
                sexualActivity: (i % 2 === 0) ? "1" : "3",
                intercourse: (i % 2 === 0) ? "1" : "3",
                sexualFunctionOverall: (i % 2 === 0) ? "3" : "1",
                sexualProblemsGrid: {
                    erection: (i % 2 === 0) ? "3" : "1",
                    orgasm: (i % 2 === 0) ? "3" : "1",
                    desire: (i % 2 === 0) ? "2" : "1"
                },
                sexualGeneralBother: (i % 2 === 0) ? "3" : "1"
            },
            hormonalStatusAndSatisfaction: {
                hotFlashes: "5",
                breastPain: "5",
                depression: "5",
                lowEnergy: (i % 3 === 0) ? "3" : "5",
                weightChange: "5",
                hormonalProblemsGrid: {
                    flashes: "0",
                    breasts: "0",
                    mood: "0",
                    energy: (i % 3 === 0) ? "2" : "0"
                },
                treatmentSatisfaction: "1"
            }
        });
    }
    return submissions;
}
