# Foundly — Démarrage de l’application

Prérequis : **JDK 21**, **Node.js 20**, **MySQL** (port 3306).

## 1. Créer la base de données

Une seule fois, dans MySQL ou phpMyAdmin :

```sql
CREATE DATABASE IF NOT EXISTS `foundly-db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Identifiants par défaut : utilisateur `root`, mot de passe vide.  
Si MySQL a un mot de passe, dans PowerShell **avant** l’étape 3 :

```powershell
$env:DB_PASSWORD = "VOTRE_MOT_DE_PASSE"
```

Démarrer le service MySQL (XAMPP / WAMP : bouton MySQL).

## 2. Lancer le backend

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

## 3. Lancer le frontend

Nouveau terminal :

```powershell
cd frontend
npm install
npm start
```

Ouvrir `http://localhost:4200`.

## 4. Comptes

| Espace | Email | Mot de passe |
|---|---|---|
| Entrepreneur | `aya.mansouri@gmail.com` | `Pass123456!` |
| Agent CRI | `fatima.elalami@cri.ma` | `Agent123456!` |
| Admin | `admin@foundly.ma` | `Admin123456!` |

Les dossiers de démonstration sont chargés automatiquement au premier démarrage du backend.
