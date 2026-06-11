# Projet Formulaire Premium

Un formulaire multi-étapes moderne et hautement interactif conçu avec une esthétique épurée (glassmorphisme, animations fluides, thèmes dynamiques).

## Fonctionnalités

- **Navigation multi-étapes** : Progression fluide entre les étapes avec une barre d'avancement animée.
- **Thème adaptatif** : Supporte automatiquement le mode sombre et le mode clair selon les préférences système.
- **Validation en temps réel** : Indication visuelle instantanée de la validité des champs (icônes de succès/erreur, messages d'aide).
- **Indicateur de force du mot de passe** : Analyse et affiche en temps réel la robustesse du mot de passe saisi.
- **Cartes de sélection interactives** : Design moderne pour le choix d'options avec icônes.
- **Écran de résumé de fin** : Présente les informations saisies lors de la soumission finale avec la possibilité de recommencer.

## Structure du Projet

```text
formulaire/
├── index.html   # Structure et contenu du formulaire
├── style.css    # Design system, variables HSL, animations et styles premium
├── app.js       # Logique de navigation, validation et gestion des états
└── README.md    # Documentation du projet
```

## Lancement en Local

Pour visualiser le projet, vous pouvez ouvrir directement le fichier `index.html` dans votre navigateur ou lancer un serveur local.

### Avec Python :
```bash
python3 -m http.server 8000
```
Puis ouvrez [http://localhost:8000](http://localhost:8000) dans votre navigateur.

---

## Configuration de Firebase (Firestore)

Pour stocker les réponses réelles dans votre propre base de données Firebase, suivez les étapes suivantes :

### 1. Créer le Projet Firebase
1. Allez sur la [Console Firebase](https://console.firebase.google.com/).
2. Cliquez sur **Ajouter un projet** (ou sélectionnez un projet existant) et suivez les étapes.

### 2. Créer la base de données Firestore
1. Dans le menu de gauche, allez dans **Build** puis cliquez sur **Firestore Database**.
2. Cliquez sur **Créer une base de données**.
3. Choisissez une localisation proche de vos utilisateurs (ex: `europe-west3` pour l'Europe).
4. Sélectionnez **Démarrer en mode production** (ou en mode test, mais la production est plus sécurisée pour la suite).

### 3. Configurer les Règles de Sécurité Firestore
1. Une fois la base créée, allez dans l'onglet **Rules** (Règles).
2. Remplacez le code existant par les règles suivantes (qui permettent à n'importe qui de soumettre le formulaire sans pouvoir lire ou modifier les données des autres) :

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /reponses/{document} {
      // Autorise uniquement l'insertion de nouvelles données
      allow create: if true;
      
      // Interdit la lecture, la modification et la suppression publiques
      allow read, update, delete: if false;
    }
  }
}
```
3. Cliquez sur **Publier**.

### 4. Récupérer les clés de configuration
1. Retournez sur l'accueil de votre console Firebase et cliquez sur l'icône **Web (</>)** pour enregistrer une application.
2. Donnez-lui un nom (ex: "Formulaire Web").
3. Copiez l'objet `firebaseConfig` fourni dans les instructions.
4. Ouvrez le fichier `firebase-config.js` de votre projet et remplacez les valeurs fictives par vos clés de configuration réelles dans l'objet `firebaseConfig` :

```javascript
const firebaseConfig = {
    apiKey: "VOTRE_API_KEY",
    authDomain: "VOTRE_AUTH_DOMAIN",
    projectId: "VOTRE_PROJECT_ID",
    storageBucket: "VOTRE_STORAGE_BUCKET",
    messagingSenderId: "VOTRE_MESSAGING_SENDER_ID",
    appId: "VOTRE_APP_ID"
};
```

