import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy, limit as limitN } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut as firebaseSignOut, onAuthStateChanged, updateProfile, sendPasswordResetEmail } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyBAkvMubOeCMZoFsE5R0ZdZR8iJAiFAgfo",
  authDomain: "gen-lang-client-0111060479.firebaseapp.com",
  projectId: "gen-lang-client-0111060479",
  storageBucket: "gen-lang-client-0111060479.firebasestorage.app",
  messagingSenderId: "489352773194",
  appId: "1:489352773194:web:abe371d21becd713b7b0b3"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, 'ai-studio-safeworkstream-53b3d33b-2ef4-4a12-ba8b-1554c6df2994');
export const auth = getAuth(app);
