import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Phone, 
  MapPin, 
  Moon, 
  Sun, 
  CheckCircle2, 
  Upload, 
  Camera, 
  ArrowLeft, 
  Bell,
  ShoppingCart,
  Mic,
  MicOff,
  Trash2,
  Plus,
  Minus,
  MessageSquare,
  X,
  ScanLine,
  Activity,
  Stethoscope,
  Globe,
  Factory,
  Sparkles,
  Download,
  Home,
  Info,
  ShieldCheck,
  Clock,
  AlertCircle,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MEDICINE_DATABASE, KENEMA_BRANCHES, MedicineKey, COMPANY_INFO } from './constants';
import { GoogleGenAI } from "@google/genai";
import confetti from 'canvas-confetti';

interface CartItem {
  medicine: string;
  details: typeof MEDICINE_DATABASE[MedicineKey];
  branch: typeof KENEMA_BRANCHES[0] & { 
    mapUrl?: string;
    reviewSnippets?: string[];
    is24Hour?: boolean;
  };
  stock: number;
  quantity: number;
}

interface SearchResult {
  medicine: string;
  details: typeof MEDICINE_DATABASE[MedicineKey];
  branches: (typeof KENEMA_BRANCHES[0] & { 
    mapUrl?: string;
    reviewSnippets?: string[];
    stock: number;
    is24Hour?: boolean;
  })[];
}

interface ValidationStatus {
  prescription: boolean;
  id: boolean;
  insurance: boolean;
  nameMatch: boolean;
  photoMatch: boolean;
  insuranceRenewed: boolean;
  message: string;
}

interface Reservation {
  id: string;
  date: string;
  medicine: string;
  branch: string;
  status: 'Confirmed' | 'Pending' | 'Ready';
}

const APP_LOGO = "https://kenemapharmacy.com/wp-content/uploads/2021/05/Kenema-Logo-1.png";

export default function App() {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [view, setView] = useState<'home' | 'search' | 'portal' | 'success' | 'symptoms' | 'admin' | 'chat' | 'history'>('home');
  const [ticketId, setTicketId] = useState('');
  const [selectedBranchForMap, setSelectedBranchForMap] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [is24HOnly, setIs24HOnly] = useState(false);
  const [apiKeyError, setApiKeyError] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [validationStatus, setValidationStatus] = useState<ValidationStatus | null>(null);
  const [validating, setValidating] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [adminStock, setAdminStock] = useState<any[]>([]);
  const [refillReminders, setRefillReminders] = useState<{ medicine: string, date: string }[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [logoClickCount, setLogoClickCount] = useState(0);
  const [isInstalled, setIsInstalled] = useState(false);
  const [serverMedicines, setServerMedicines] = useState<any[]>([]);
  const [scannedDosage, setScannedDosage] = useState<string | null>(null);
  const [notificationType, setNotificationType] = useState<'success' | 'error' | 'info'>('info');
  const [searchFilters, setSearchFilters] = useState({ manufacturer: '', type: '', strength: '' });
  const [previews, setPreviews] = useState<{ [key: string]: string }>({});

  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'prescription' | 'id' | 'insurance') => {
    const file = e.target.files?.[0] || null;
    if (previews[type]) URL.revokeObjectURL(previews[type]);
    
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviews(prev => ({ ...prev, [type]: url }));
      if (type === 'prescription') setPrescriptionFile(file);
      if (type === 'id') setIdFile(file);
      if (type === 'insurance') setInsuranceFile(file);
    } else {
      setPreviews(prev => {
        const next = { ...prev };
        delete next[type];
        return next;
      });
      if (type === 'prescription') setPrescriptionFile(null);
      if (type === 'id') setIdFile(null);
      if (type === 'insurance') setInsuranceFile(null);
    }
  };

  useEffect(() => {
    return () => {
      Object.values(previews).forEach(url => URL.revokeObjectURL(url as string));
    };
  }, [previews]);

  useEffect(() => {
    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'undefined') {
      setApiKeyError(true);
      console.error("GEMINI_API_KEY is missing!");
    }
  }, []);

  const callGemini = async (params: any, retries = 3, delay = 1000): Promise<any> => {
    if (apiKeyError) {
      throw new Error("API_KEY_MISSING");
    }
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    try {
      return await ai.models.generateContent(params);
    } catch (error: any) {
      if (error?.message?.includes("429") || error?.status === "RESOURCE_EXHAUSTED" || error?.message?.includes("RESOURCE_EXHAUSTED")) {
        if (retries > 0) {
          await new Promise(resolve => setTimeout(resolve, delay));
          return callGemini(params, retries - 1, delay * 2);
        }
        throw new Error("QUOTA_EXCEEDED");
      }
      throw error;
    }
  };

  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [symptomInput, setSymptomInput] = useState('');
  const [symptomResult, setSymptomResult] = useState<string | null>(null);
  const [symptomLoading, setSymptomLoading] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    
    const installedHandler = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  const fetchMedicines = async () => {
    try {
      const res = await fetch('/api/medicines');
      const data = await res.json();
      setServerMedicines(data);
    } catch (e) {}
  };

  useEffect(() => {
    fetchMedicines();
    const saved = localStorage.getItem('tena_reservations');
    if (saved) setReservations(JSON.parse(saved));
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
  }, [darkMode]);

  useEffect(() => {
    if (searchTerm.trim()) {
      const filtered = Object.keys(MEDICINE_DATABASE).filter(k => 
        k.toLowerCase().startsWith(searchTerm.toLowerCase())
      );
      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  }, [searchTerm]);

  const showNotification = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setNotification(msg);
    setNotificationType(type);
    setTimeout(() => setNotification(null), 3000);
  };

  const performSearch = async (termOverride?: string) => {
    const term = termOverride || searchTerm;
    if (!term.trim()) return;
    
    setLoading(true);
    setResults(null);
    setExplanation(null);
    setShowSuggestions(false);

    try {
      // Parallelize data fetching for speed
      const [medicineDetails, userCoords] = await Promise.all([
        (async () => {
          // 1. Get Medicine Details
          const serverMatch = serverMedicines.find(m => m.name.toLowerCase() === term.toLowerCase());
          if (serverMatch) return { ...serverMatch };

          const medKey = Object.keys(MEDICINE_DATABASE).find(k => 
            k.toLowerCase() === term.toLowerCase()
          ) as MedicineKey | undefined;
          if (medKey) return MEDICINE_DATABASE[medKey];

          try {
            const medInfoResponse = await callGemini({
              model: "gemini-3-flash-preview",
              contents: `Provide realistic pharmaceutical details for the medicine "${term}". 
              Return ONLY a JSON object with these keys: type, strength, mfg, origin, price (in ETB), dosage, category.`,
              config: { responseMimeType: "application/json" }
            });
            return JSON.parse(medInfoResponse.text);
          } catch (e) {
            return { type: "Unknown", strength: "N/A", mfg: "N/A", origin: "N/A", price: "N/A", dosage: "Consult Pharmacist", category: "N/A" };
          }
        })(),
        (async () => {
          try {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 2000 });
            });
            return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          } catch (e) {
            return undefined;
          }
        })()
      ]);

      if (scannedDosage) {
        medicineDetails.dosage = scannedDosage;
      }

      // 2. Find Multiple Branches using Google Maps Grounding
      let foundBranches: any[] = [];
      try {
        const response = await callGemini({
          model: "gemini-2.5-flash",
          contents: `Find the top 10 nearest Kenema Pharmacy branches in Addis Ababa, Ethiopia. ${is24HOnly ? 'Only include 24-hour branches.' : ''} 
          For each branch, provide its name, exact location, Google Maps URL, and 2-3 brief patient review snippets.`,
          config: {
            tools: [{ googleMaps: {} }],
            toolConfig: {
              retrievalConfig: {
                latLng: userCoords
              }
            }
          }
        });

        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        foundBranches = groundingChunks.map((chunk: any) => {
          const title = chunk.maps?.title || "Kenema Pharmacy";
          const mapUrl = chunk.maps?.uri || "";
          const reviewSnippets = chunk.maps?.placeAnswerSources?.reviewSnippets?.map((s: any) => s.text) || [];
          
          const localMatch = KENEMA_BRANCHES.find(b => 
            title.toLowerCase().includes(b.name.toLowerCase()) || 
            b.name.toLowerCase().includes(title.toLowerCase())
          );

          return {
            name: title.replace("Kenema Pharmacy", "").trim() || "Branch",
            silk: localMatch?.silk || "",
            location: title,
            mapUrl,
            reviewSnippets,
            is24Hour: localMatch?.is24Hour || false,
            stock: Math.floor(Math.random() * 30)
          };
        });
      } catch (e) {
        console.error("Grounding failed", e);
      }

      // Merge with local branches
      const aiBranchNames = new Set(foundBranches.map(b => b.name.toLowerCase()));
      const otherBranches = await Promise.all(KENEMA_BRANCHES
        .filter(b => !aiBranchNames.has(b.name.toLowerCase()))
        .map(async b => {
          let stock = Math.floor(Math.random() * 20);
          try {
            const res = await fetch(`/api/stock?medicine=${encodeURIComponent(term)}&branch=${encodeURIComponent(b.name)}`);
            const data = await res.json();
            if (data.stock !== undefined) stock = data.stock;
          } catch (e) {}
          
          return {
            ...b,
            mapUrl: `https://www.google.com/maps/search/?api=1&query=Kenema+Pharmacy+${encodeURIComponent(b.name)}+Addis+Ababa`,
            reviewSnippets: [],
            stock: stock
          };
        }));

      let finalBranches = [...foundBranches, ...otherBranches];
      finalBranches = finalBranches.map(b => ({
        ...b,
        mapUrl: b.mapUrl || `https://www.google.com/maps/search/?api=1&query=Kenema+Pharmacy+${encodeURIComponent(b.name)}+Addis+Ababa`
      }));
      
      finalBranches = finalBranches.filter(b => b.stock > 0);
      if (is24HOnly) finalBranches = finalBranches.filter(b => b.is24Hour);
      finalBranches.sort((a, b) => b.stock - a.stock);

      // Apply search filters to medicine details if needed
      // (Usually filters apply to the branches or the medicine itself)
      
      setResults({
        medicine: term,
        details: medicineDetails,
        branches: finalBranches
      });

      // 3. Get AI Insight (Optional, parallelized if needed but here just async)
      callGemini({
        model: "gemini-3-flash-preview",
        contents: `Briefly explain what ${term} is used for and one important precaution. Keep it under 20 words.`
      }).then(res => setExplanation(res.text)).catch(() => {});

    } catch (error: any) {
      console.error("Search Error:", error);
      if (error.message === "API_KEY_MISSING") {
        showNotification("API Key is missing. Please configure it in AI Studio Secrets.");
      } else if (error.message === "QUOTA_EXCEEDED") {
        showNotification("AI is busy right now. Please wait a moment and try again.");
      } else {
        showNotification("Search failed. Please check your internet connection.");
      }
    } finally {
      setLoading(false);
    }
  };

  const validateDocuments = async (): Promise<ValidationStatus | null> => {
    if (!prescriptionFile || !idFile || !insuranceFile || !patientName.trim()) {
      showNotification("Please upload all documents and enter patient name.");
      return null;
    }

    setValidating(true);
    setValidationStatus(null);

    try {
      const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = error => reject(error);
      });

      const [presBase64, idBase64, insBase64] = await Promise.all([
        toBase64(prescriptionFile),
        toBase64(idFile),
        toBase64(insuranceFile)
      ]);

      const currentYear = new Date().getFullYear();

      const response = await callGemini({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { inlineData: { data: presBase64, mimeType: prescriptionFile.type } },
              { inlineData: { data: idBase64, mimeType: idFile.type } },
              { inlineData: { data: insBase64, mimeType: insuranceFile.type } },
              { text: `Quickly verify: 1. Prescription valid? 2. ID name matches "${patientName}"? 3. Insurance name matches "${patientName}"? 4. Insurance renewed for ${currentYear}? 5. ID photo matches Insurance photo?
              Return ONLY JSON: {prescription:bool, id:bool, insurance:bool, nameMatch:bool, photoMatch:bool, insuranceRenewed:bool, message:string}` }
            ]
          }
        ],
        config: { responseMimeType: "application/json" }
      });

      const status: ValidationStatus = JSON.parse(response.text);
      setValidationStatus(status);
      return status;

    } catch (error: any) {
      console.error("Validation Error:", error);
      showNotification("Verification failed. Please try again.");
      return null;
    } finally {
      setValidating(false);
    }
  };

  const handleScanPrescription = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanning(true);
    setLoading(true);
    showNotification("AI is reading your prescription...");

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = (reader.result as string).split(',')[1];
        
        try {
          const response = await callGemini({
            model: "gemini-3-flash-preview",
            contents: [
              {
                parts: [
                  { inlineData: { data: base64Data, mimeType: file.type } },
                  { text: "Analyze this prescription. Extract: 1. The name of the primary medication. 2. The specific dosage instructions (e.g. 'Take 1 tablet twice daily'). Return ONLY a JSON object with keys 'name' and 'dosage'." }
                ]
              }
            ],
            config: { responseMimeType: "application/json" }
          });

          const data = JSON.parse(response.text);
          const extractedMed = data.name || "";
          const extractedDosage = data.dosage || "";
          
          if (extractedMed) {
            setScannedDosage(extractedDosage);
            setSearchTerm(extractedMed);
            performSearch(extractedMed);
            showNotification(`Found: ${extractedMed}`);
          } else {
            showNotification("Could not read medicine name.");
          }
        } catch (error: any) {
          console.error("Prescription Scan Error:", error);
          if (error.message === "QUOTA_EXCEEDED") {
            showNotification("AI is busy. Please try again in a moment.");
          } else {
            showNotification("Could not scan prescription.");
          }
        }
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Scan error:", error);
      showNotification("Scanning failed. Try typing.");
    } finally {
      setScanning(false);
    }
  };

  const getAIExplanation = async (medName: string) => {
    setExplaining(true);
    try {
      const response = await callGemini({
        model: "gemini-3-flash-preview",
        contents: `Explain the medication "${medName}" in simple terms for a patient. Include common uses, what to avoid, and a friendly health tip. Keep it concise (under 100 words).`,
      });
      setExplanation(response.text || "Could not generate explanation.");
    } catch (error: any) {
      console.error("AI Error:", error);
      if (error.message === "QUOTA_EXCEEDED") {
        setExplanation("AI is currently at capacity. Please try again in a few seconds.");
      } else {
        setExplanation("Sorry, I couldn't get an explanation right now.");
      }
    } finally {
      setExplaining(false);
    }
  };

  const startVoiceSearch = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      showNotification("Voice search not supported in this browser.");
      return;
    }
    
    const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.start();
    setIsListening(true);

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setSearchTerm(transcript);
      performSearch(transcript);
      setIsListening(false);
    };

    recognition.onerror = () => {
      setIsListening(false);
      showNotification("Voice recognition failed.");
    };

    recognition.onend = () => {
      setIsListening(false);
    };
  };

  const handleChat = async () => {
    if (!chatInput.trim()) return;
    const userMsg = { role: 'user' as const, text: chatInput };
    setChatMessages([...chatMessages, userMsg]);
    setChatInput('');
    
    try {
      const response = await callGemini({
        model: "gemini-3-flash-preview",
        contents: `You are a helpful pharmacy assistant for Kenema Pharmacy. Answer the user's question: "${chatInput}". Keep it professional and helpful.`,
      });
      setChatMessages(prev => [...prev, { role: 'ai', text: response.text }]);
    } catch (e) {
      setChatMessages(prev => [...prev, { role: 'ai', text: "Sorry, I'm having trouble connecting right now." }]);
    }
  };

  const fetchAdminStock = async () => {
    try {
      const res = await fetch('/api/stock');
      const data = await res.json();
      setAdminStock(data);
    } catch (e) {}
  };

  const updateStock = async (medicine: string, branch: string, stock: number) => {
    try {
      await fetch('/api/stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ medicine, branch, stock })
      });
      fetchAdminStock();
      showNotification("Stock updated successfully!");
    } catch (e) {}
  };

  const updateMedicineDetails = async (medData: any) => {
    try {
      await fetch('/api/medicines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(medData)
      });
      fetchMedicines();
      showNotification("Medicine details updated!");
    } catch (e) {}
  };

  const addRefillReminder = (medicine: string) => {
    const date = new Date();
    date.setDate(date.getDate() + 30); // 30 days refill
    const reminder = { medicine, date: date.toLocaleDateString() };
    setRefillReminders([...refillReminders, reminder]);
    showNotification(`Refill reminder set for ${medicine}!`);
  };
  const handleSymptomCheck = async () => {
    if (!symptomInput.trim()) return;
    setSymptomLoading(true);
    setSymptomResult(null);
    try {
      const response = await callGemini({
        model: "gemini-3-flash-preview",
        contents: `A patient is describing their symptoms: "${symptomInput}". 
        Suggest 2-3 common over-the-counter (OTC) medications available in a pharmacy that might help. 
        Also, provide a clear disclaimer that this is not medical advice and they should consult a pharmacist or doctor. 
        Keep it concise and professional.`,
      });
      setSymptomResult(response.text);
    } catch (error: any) {
      console.error("Symptom Check Error:", error);
      if (error.message === "QUOTA_EXCEEDED") {
        setSymptomResult("AI is currently at capacity. Please try again in a few seconds.");
      } else {
        setSymptomResult("Could not analyze symptoms right now.");
      }
    } finally {
      setSymptomLoading(false);
    }
  };

  const addToCart = (branch: SearchResult['branches'][0]) => {
    if (!results) return;
    const newItem: CartItem = {
      medicine: results.medicine,
      details: results.details,
      branch: branch,
      stock: branch.stock,
      quantity: 1
    };
    setCart([...cart, newItem]);
    showNotification(`${results.medicine} added to cart!`);
    setResults(null);
    setSearchTerm('');
  };

  const removeFromCart = (index: number) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const handleReserve = () => {
    if (cart.length === 0) {
      showNotification("Your cart is empty.");
      return;
    }
    setView('portal');
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const status = await validateDocuments();
    
    if (!status) return;

    if (status.prescription && status.id && status.insurance && status.nameMatch && status.photoMatch && status.insuranceRenewed) {
      const id = "KM-" + Math.floor(Math.random() * 90000 + 10000);
      setTicketId(id);
      
      const newRes: Reservation = {
        id,
        date: new Date().toLocaleDateString(),
        medicine: cart[0]?.medicine || "Medication",
        branch: cart[0]?.branch.name || "Kenema Branch",
        status: 'Confirmed'
      };
      
      const updatedRes = [newRes, ...reservations];
      setReservations(updatedRes);
      localStorage.setItem('tena_reservations', JSON.stringify(updatedRes));
      
      setView('success');
      
      // Confetti celebration!
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#e67e22', '#f39c12', '#27ae60']
      });

      showNotification("Reservation Confirmed!", 'success');
    } else {
      // Alert the patient about what is incorrect
      let errors = [];
      if (!status.prescription) errors.push("Invalid Prescription");
      if (!status.nameMatch) errors.push("Name on ID/Insurance doesn't match patient name");
      if (!status.photoMatch) errors.push("Photos on ID and Insurance do not match");
      if (!status.insuranceRenewed) errors.push("Insurance card is not renewed for the current year");
      
      showNotification(`Reservation Failed: ${errors[0]}`, 'error');
      alert(`Reservation Failed:\n\n${errors.join("\n")}\n\nDetails: ${status.message}`);
    }
  };

  const resetApp = () => {
    setSearchTerm('');
    setResults(null);
    setCart([]);
    setExplanation(null);
    setView('home');
    setSymptomInput('');
    setSymptomResult(null);
    setPatientName('');
    setValidationStatus(null);
    setPrescriptionFile(null);
    setIdFile(null);
    setInsuranceFile(null);
  };

  const handleLogoClick = () => {
    setLogoClickCount(prev => {
      const next = prev + 1;
      if (next === 5) {
        setView('admin');
        showNotification("Admin Mode Unlocked");
        return 0;
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen pb-20 transition-colors duration-300">
      {/* Validation Loading Overlay */}
      <AnimatePresence>
        {validating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10002] bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center text-white"
          >
            <div className="spiral-loader mb-6"></div>
            <h3 className="text-xl font-black uppercase tracking-widest animate-pulse">Verifying Documents</h3>
            <p className="text-gray-300 text-sm mt-2">Checking prescription, ID, and insurance...</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notification Toast */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 20 }}
            exit={{ opacity: 0, scale: 0.9, y: -20 }}
            className="fixed top-0 left-0 right-0 z-[10001] flex justify-center px-4"
          >
            <div className={`
              ${notificationType === 'success' ? 'bg-[#27ae60]' : notificationType === 'error' ? 'bg-[#e74c3c]' : 'bg-[#1e293b] dark:bg-[#e67e22]'}
              text-white px-8 py-4 rounded-3xl shadow-2xl flex items-center gap-4 border-2 border-white/20
            `}>
              <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
                {notificationType === 'success' ? <CheckCircle2 className="w-5 h-5 text-white" /> : 
                 notificationType === 'error' ? <AlertCircle className="w-5 h-5 text-white" /> : 
                 <Bell className="w-5 h-5 text-white" />}
              </div>
              <span className="font-black text-sm uppercase tracking-wide">{notification}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="bg-[#ffb74d] p-5 text-center shadow-lg flex flex-col items-center relative">
        <div className="absolute top-5 left-5 flex gap-2">
          <button 
            onClick={() => setView('home')}
            className={`p-2 rounded-xl transition-all ${view === 'home' ? 'bg-white text-[#e67e22]' : 'bg-white/20 text-white hover:bg-white/40'}`}
          >
            <Home className="w-5 h-5" />
          </button>
          <button 
            onClick={() => setView('search')}
            className={`p-2 rounded-xl transition-all ${view === 'search' ? 'bg-white text-[#e67e22]' : 'bg-white/20 text-white hover:bg-white/40'}`}
          >
            <Search className="w-5 h-5" />
          </button>
        </div>

        <motion.div 
          whileHover={{ scale: 1.1, rotate: 5 }}
          onClick={handleLogoClick}
          className="w-16 h-16 bg-white rounded-full border-4 border-white overflow-hidden shadow-inner mb-2 flex items-center justify-center cursor-pointer"
        >
          <img 
            src={APP_LOGO} 
            alt="Kenema Logo" 
            className="w-full h-full object-contain p-1"
            referrerPolicy="no-referrer"
            crossOrigin="anonymous"
          />
        </motion.div>
        <h1 className="text-2xl font-bold m-0">
          Tena<span className="text-white">medi</span>
        </h1>
      </header>

      <main className="max-w-md mx-auto">
        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-6 space-y-6"
            >
              <section className="text-center space-y-2">
                <h2 className="text-4xl font-black text-[#e67e22] tracking-tight">TenaMedi</h2>
                <p className="text-gray-400 font-bold uppercase tracking-[0.2em] text-[10px]">Smart Pharmacy Network</p>
              </section>

              {/* Bento Grid */}
              <div className="grid grid-cols-2 gap-4">
                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView('search')}
                  className="col-span-2 bg-gradient-to-br from-[#e67e22] to-[#d35400] p-8 rounded-[40px] text-white shadow-2xl shadow-orange-200 relative overflow-hidden group"
                >
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl group-hover:scale-150 transition-transform"></div>
                  <Search className="w-12 h-12 mb-4" />
                  <h3 className="text-2xl font-black mb-1">Search Medicine</h3>
                  <p className="text-orange-100 text-xs font-bold uppercase tracking-widest">Find & Reserve Now</p>
                </motion.button>

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView('symptoms')}
                  className="bg-blue-500 p-6 rounded-[32px] text-white shadow-xl shadow-blue-100 flex flex-col justify-between aspect-square"
                >
                  <Stethoscope className="w-8 h-8" />
                  <div>
                    <h3 className="text-lg font-black">Symptom Checker</h3>
                    <p className="text-blue-100 text-[10px] font-bold uppercase">AI Diagnosis</p>
                  </div>
                </motion.button>

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView('chat')}
                  className="bg-emerald-500 p-6 rounded-[32px] text-white shadow-xl shadow-emerald-100 flex flex-col justify-between aspect-square"
                >
                  <MessageSquare className="w-8 h-8" />
                  <div>
                    <h3 className="text-lg font-black">AI Assistant</h3>
                    <p className="text-emerald-100 text-[10px] font-bold uppercase">24/7 Support</p>
                  </div>
                </motion.button>

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView('portal')}
                  className="bg-white dark:bg-gray-800 p-6 rounded-[32px] border border-gray-100 shadow-sm flex items-center justify-between hover:bg-gray-50 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center">
                      <ScanLine className="w-6 h-6 text-[#e67e22]" />
                    </div>
                    <div className="text-left">
                      <h3 className="text-lg font-black">Fast Track</h3>
                      <p className="text-gray-400 text-[10px] font-bold uppercase">Upload Prescription</p>
                    </div>
                  </div>
                  <ArrowLeft className="w-6 h-6 rotate-180 text-gray-300" />
                </motion.button>

                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setView('history')}
                  className="bg-white dark:bg-gray-800 p-6 rounded-[32px] border border-gray-100 shadow-sm flex items-center justify-between hover:bg-gray-50 transition-all"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center">
                      <Clock className="w-6 h-6 text-blue-500" />
                    </div>
                    <div className="text-left">
                      <h3 className="text-lg font-black">History</h3>
                      <p className="text-gray-400 text-[10px] font-bold uppercase">Past Reservations</p>
                    </div>
                  </div>
                  <ArrowLeft className="w-6 h-6 rotate-180 text-gray-300" />
                </motion.button>
              </div>

              {/* Refill Reminders */}
              {refillReminders.length > 0 && (
                <section className="space-y-4">
                  <h3 className="text-sm font-black uppercase tracking-widest text-gray-400">Refill Reminders</h3>
                  <div className="space-y-2">
                    {refillReminders.map((r, i) => (
                      <div key={i} className="bg-orange-50 p-4 rounded-2xl border border-orange-100 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Clock className="w-5 h-5 text-orange-500" />
                          <div>
                            <p className="text-sm font-black">{r.medicine}</p>
                            <p className="text-[10px] font-bold text-orange-400">Due: {r.date}</p>
                          </div>
                        </div>
                        <button onClick={() => performSearch(r.medicine)} className="text-[10px] font-black text-orange-600 bg-white px-3 py-1 rounded-full shadow-sm">REORDER</button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </motion.div>
          )}

          {view === 'chat' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="p-4 h-[80vh] flex flex-col"
            >
              <div className="flex items-center gap-3 mb-6">
                <button onClick={() => setView('home')} className="p-2 bg-gray-100 rounded-xl"><ArrowLeft className="w-5 h-5" /></button>
                <h2 className="text-xl font-black">AI Assistant</h2>
              </div>
              <div className="flex-1 overflow-y-auto space-y-4 mb-4 p-2">
                {chatMessages.length === 0 && (
                  <div className="text-center py-10 text-gray-400">
                    <Sparkles className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    <p className="text-sm font-bold">How can I help you today?</p>
                  </div>
                )}
                {chatMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] p-4 rounded-3xl text-sm font-medium ${m.role === 'user' ? 'bg-[#e67e22] text-white rounded-tr-none' : 'bg-gray-100 text-gray-800 rounded-tl-none'}`}>
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleChat()}
                  placeholder="Ask anything..."
                  className="flex-1 p-4 bg-gray-100 rounded-2xl outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button onClick={handleChat} className="p-4 bg-[#e67e22] text-white rounded-2xl shadow-lg"><Plus className="w-6 h-6 rotate-45" /></button>
              </div>
            </motion.div>
          )}

          {view === 'admin' && (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-4 space-y-6"
            >
              <div className="flex items-center gap-3 mb-6">
                <button onClick={() => setView('home')} className="p-2 bg-gray-100 rounded-xl"><ArrowLeft className="w-5 h-5" /></button>
                <h2 className="text-xl font-black">Admin Portal</h2>
              </div>
              
              <div className="bg-white p-6 rounded-[32px] shadow-sm border border-gray-100 space-y-4">
                <h3 className="font-black text-sm uppercase tracking-widest text-gray-400">Update Medicine Info</h3>
                <div className="space-y-3">
                  <input id="med-name" type="text" placeholder="Medicine Name" className="w-full p-4 bg-gray-50 rounded-2xl outline-none" />
                  <div className="grid grid-cols-2 gap-2">
                    <input id="med-type" type="text" placeholder="Type (e.g. Antibiotic)" className="p-4 bg-gray-50 rounded-2xl outline-none" />
                    <input id="med-strength" type="text" placeholder="Strength (e.g. 500mg)" className="p-4 bg-gray-50 rounded-2xl outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input id="med-mfg" type="text" placeholder="Manufacturer" className="p-4 bg-gray-50 rounded-2xl outline-none" />
                    <input id="med-origin" type="text" placeholder="Origin Country" className="p-4 bg-gray-50 rounded-2xl outline-none" />
                  </div>
                  <input id="med-price" type="text" placeholder="Price (e.g. ETB 500)" className="w-full p-4 bg-gray-50 rounded-2xl outline-none" />
                  <input id="med-dosage" type="text" placeholder="Dosage Instructions" className="w-full p-4 bg-gray-50 rounded-2xl outline-none" />
                  <button 
                    onClick={() => {
                      const data = {
                        name: (document.getElementById('med-name') as HTMLInputElement).value,
                        type: (document.getElementById('med-type') as HTMLInputElement).value,
                        strength: (document.getElementById('med-strength') as HTMLInputElement).value,
                        mfg: (document.getElementById('med-mfg') as HTMLInputElement).value,
                        origin: (document.getElementById('med-origin') as HTMLInputElement).value,
                        price: (document.getElementById('med-price') as HTMLInputElement).value,
                        dosage: (document.getElementById('med-dosage') as HTMLInputElement).value,
                        category: "Prescription Only"
                      };
                      updateMedicineDetails(data);
                    }}
                    className="w-full bg-blue-600 text-white p-4 rounded-2xl font-black shadow-lg"
                  >
                    Save Medicine Info
                  </button>
                </div>
              </div>

              <div className="bg-white p-6 rounded-[32px] shadow-sm border border-gray-100 space-y-4">
                <h3 className="font-black text-sm uppercase tracking-widest text-gray-400">Update Stock</h3>
                <div className="space-y-3">
                  <select id="admin-med" className="w-full p-4 bg-gray-50 rounded-2xl outline-none">
                    {Object.keys(MEDICINE_DATABASE).map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <select id="admin-branch" className="w-full p-4 bg-gray-50 rounded-2xl outline-none">
                    {KENEMA_BRANCHES.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                  </select>
                  <input id="admin-count" type="number" placeholder="Stock Count" className="w-full p-4 bg-gray-50 rounded-2xl outline-none" />
                  <button 
                    onClick={() => {
                      const med = (document.getElementById('admin-med') as HTMLSelectElement).value;
                      const branch = (document.getElementById('admin-branch') as HTMLSelectElement).value;
                      const count = parseInt((document.getElementById('admin-count') as HTMLInputElement).value);
                      updateStock(med, branch, count);
                    }}
                    className="w-full bg-black text-white p-4 rounded-2xl font-black shadow-lg"
                  >
                    Update Inventory
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="font-black text-sm uppercase tracking-widest text-gray-400">Current Inventory</h3>
                <button onClick={fetchAdminStock} className="text-xs font-black text-blue-500">Refresh Data</button>
                <div className="space-y-2">
                  {adminStock.map((s, i) => (
                    <div key={i} className="bg-gray-50 p-4 rounded-2xl flex justify-between items-center">
                      <div>
                        <p className="text-sm font-black">{s.medicine_name}</p>
                        <p className="text-[10px] font-bold text-gray-400">{s.branch_name}</p>
                      </div>
                      <span className="text-lg font-black text-[#e67e22]">{s.stock_count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="max-w-2xl mx-auto px-6 pt-10 pb-20"
            >
              <div className="flex items-center gap-3 mb-8">
                <button onClick={() => setView('home')} className="p-2 bg-gray-100 rounded-xl"><ArrowLeft className="w-5 h-5" /></button>
                <h2 className="text-xl font-black">Reservation History</h2>
              </div>

              <div className="space-y-4">
                {reservations.length === 0 ? (
                  <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-[48px] border border-dashed border-gray-200">
                    <Clock className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-400 font-bold">No past reservations found.</p>
                  </div>
                ) : (
                  reservations.map((res) => (
                    <motion.div
                      key={res.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white dark:bg-gray-800 p-6 rounded-[32px] border border-gray-100 shadow-sm flex items-center justify-between"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center">
                          <CheckCircle2 className="w-6 h-6 text-green-500" />
                        </div>
                        <div>
                          <h3 className="font-black text-lg">{res.medicine}</h3>
                          <p className="text-gray-400 text-[10px] font-bold uppercase">{res.branch} • {res.date}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="bg-green-100 text-green-600 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">
                          {res.status}
                        </span>
                        <p className="text-gray-300 text-[10px] font-bold mt-1">ID: {res.id}</p>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {view === 'search' && (
            <motion.div
              key="search"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-4"
            >
              <section className="bg-[var(--card)] p-5 rounded-3xl shadow-[var(--shadow)] mb-4 glass-card">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-bold">Find Medicine</h2>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="relative flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && performSearch()}
                        onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                        placeholder="Search medicine..."
                        className="w-full p-4 pr-12 border border-gray-100 rounded-2xl bg-[var(--card)] text-[var(--text)] focus:ring-2 focus:ring-[#e67e22] outline-none shadow-sm"
                      />
                      <button
                        onClick={startVoiceSearch}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full transition-colors ${isListening ? 'bg-red-100 text-red-500 animate-pulse' : 'text-gray-400 hover:bg-gray-100'}`}
                      >
                        {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                      </button>
                    </div>
                    <button
                      onClick={() => performSearch()}
                      className="bg-[#e67e22] text-white p-4 rounded-2xl shadow-md hover:bg-[#d35400] transition-all"
                    >
                      <Search className="w-6 h-6" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-500" />
                      <span className="text-xs font-bold">Show 24-Hour Branches Only</span>
                    </div>
                    <button 
                      onClick={() => setIs24HOnly(!is24HOnly)}
                      className={`w-12 h-6 rounded-full transition-all relative ${is24HOnly ? 'bg-blue-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${is24HOnly ? 'left-7' : 'left-1'}`}></div>
                    </button>
                  </div>

                  {/* Advanced Filters */}
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    <select 
                      onChange={(e) => setSearchFilters(f => ({ ...f, type: e.target.value }))}
                      className="bg-gray-50 dark:bg-gray-900 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border-none outline-none"
                    >
                      <option value="">Form</option>
                      <option value="Antibiotic">Antibiotic</option>
                      <option value="Analgesic">Analgesic</option>
                      <option value="Antidiabetic">Antidiabetic</option>
                    </select>
                    <select 
                      onChange={(e) => setSearchFilters(f => ({ ...f, manufacturer: e.target.value }))}
                      className="bg-gray-50 dark:bg-gray-900 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border-none outline-none"
                    >
                      <option value="">Maker</option>
                      <option value="GSK">GSK</option>
                      <option value="Pfizer">Pfizer</option>
                      <option value="Bayer">Bayer</option>
                    </select>
                  </div>

                  {/* Suggestions List */}
                  <AnimatePresence>
                    {showSuggestions && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="suggestions-list"
                      >
                        {suggestions.map((s) => (
                          <div 
                            key={s} 
                            className="suggestion-item"
                            onClick={() => {
                              setSearchTerm(s);
                              performSearch(s);
                              setShowSuggestions(false);
                            }}
                          >
                            {s}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleScanPrescription} 
                    accept="image/*" 
                    capture="environment" 
                    className="hidden" 
                  />
                </div>

                <div className="mt-4 flex justify-end items-center">
                  <button
                    onClick={() => setDarkMode(!darkMode)}
                    className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-yellow-400 transition-colors"
                    aria-label="Toggle Dark Mode"
                  >
                    {darkMode ? <Sun className="w-5 h-5 fill-current" /> : <Moon className="w-5 h-5 fill-current" />}
                  </button>
                </div>
              </section>

              {/* Results Section */}
              <section className="min-h-[200px]">
                {loading && (
                  <div className="flex flex-col items-center justify-center py-12">
                    <div className="spiral-loader"></div>
                    <p className="text-[#e67e22] font-bold mt-6 text-lg animate-pulse">
                      {scanning ? 'AI Reading Prescription...' : 'Scanning Inventory...'}
                    </p>
                  </div>
                )}

                {!loading && results && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center"
                  >
                    {/* Medicine Details Card */}
                    <div className="bg-[var(--card)] w-full p-6 rounded-[32px] shadow-[var(--shadow)] border border-gray-100 mb-6 glass-card overflow-hidden">
                      <div className="flex justify-between items-start mb-6">
                        <div>
                          <h3 className="text-2xl font-black text-[#e67e22] tracking-tight">{results.medicine}</h3>
                          <div className="flex items-center gap-1 mt-1">
                            <Activity className="w-3 h-3 text-green-500" />
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{results.details.type}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-2xl font-black">{results.details.price}</p>
                          <p className="text-[10px] font-bold text-gray-400">EST. PRICE</p>
                        </div>
                      </div>

                      <div className="bento-grid">
                        <div className="bento-item">
                          <Stethoscope className="w-4 h-4 text-[#e67e22]" />
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Strength</span>
                          <span className="text-sm font-bold">{results.details.strength}</span>
                        </div>
                        <div className="bento-item">
                          <Globe className="w-4 h-4 text-[#3498db]" />
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Origin</span>
                          <span className="text-sm font-bold">{results.details.origin}</span>
                        </div>
                        <div className="bento-item">
                          <Factory className="w-4 h-4 text-[#9b59b6]" />
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Maker</span>
                          <span className="text-sm font-bold">{results.details.mfg}</span>
                        </div>
                        <div className="bento-item">
                          <CheckCircle2 className="w-4 h-4 text-green-500" />
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Availability</span>
                          <span className="text-sm font-bold">{results.branches.some(b => b.stock > 0) ? 'Available in Branches' : 'Out of Stock'}</span>
                        </div>
                      </div>

                      <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-gray-100">
                        <p className="text-[10px] font-black text-gray-400 mb-2 uppercase tracking-widest">Pharmacist Note</p>
                        <p className="text-sm font-medium italic">"{results.details.dosage}"</p>
                      </div>

                      <AnimatePresence>
                        {explanation && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-2xl border border-blue-100"
                          >
                            <p className="text-[10px] font-black text-blue-500 mb-1 uppercase flex items-center gap-1">
                              <Sparkles className="w-3 h-3" /> AI Insight
                            </p>
                            <p className="text-xs leading-relaxed font-medium">{explanation}</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Branches List Header */}
                    <div className="w-full space-y-4 px-2">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex flex-col">
                          <h4 className="text-sm font-black text-gray-400 uppercase tracking-widest">Available Branches</h4>
                          <span className="text-[10px] font-bold text-orange-500">
                            {results.branches.length} LOCATIONS FOUND
                          </span>
                        </div>
                        <div className="flex bg-gray-100 dark:bg-gray-900 p-1 rounded-xl">
                          <button 
                            onClick={() => setViewMode('list')}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${viewMode === 'list' ? 'bg-white dark:bg-gray-800 shadow-sm text-[#e67e22]' : 'text-gray-400'}`}
                          >
                            LIST
                          </button>
                          <button 
                            onClick={() => setViewMode('map')}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all ${viewMode === 'map' ? 'bg-white dark:bg-gray-800 shadow-sm text-[#e67e22]' : 'text-gray-400'}`}
                          >
                            MAP
                          </button>
                        </div>
                      </div>
                      
                      {viewMode === 'list' ? (
                        results.branches.map((branch, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="bg-white dark:bg-gray-800 p-5 rounded-[28px] shadow-sm border border-gray-100 flex flex-col gap-4"
                          >
                            <div className="flex justify-between items-start">
                              <div className="flex gap-3">
                                <div className="w-10 h-10 bg-orange-50 rounded-full flex items-center justify-center flex-shrink-0">
                                  <MapPin className="w-5 h-5 text-[#e67e22]" />
                                </div>
                                <div>
                                  <p className="text-sm font-black">Kenema {branch.name}</p>
                                  <p className="text-[10px] font-bold text-gray-400">{branch.location}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    <div className={`w-2 h-2 rounded-full ${branch.stock >= 5 ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                    <span className={`text-[10px] font-black ${branch.stock >= 5 ? 'text-green-600' : 'text-red-600'}`}>
                                      {branch.stock === 0 ? 'OUT OF STOCK' : branch.stock < 5 ? `LOW STOCK (${branch.stock})` : `${branch.stock} IN STOCK`}
                                    </span>
                                    {branch.is24Hour && (
                                      <span className="text-[10px] font-black bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                                        <Clock className="w-2 h-2" /> 24H
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {branch.reviewSnippets && branch.reviewSnippets.length > 0 && (
                              <div className="space-y-1">
                                {branch.reviewSnippets.slice(0, 2).map((snippet, sIdx) => (
                                  <p key={sIdx} className="text-[9px] text-gray-500 italic bg-gray-50 dark:bg-gray-900/20 p-2 rounded-lg border-l-2 border-orange-100">
                                    "{snippet}"
                                  </p>
                                ))}
                              </div>
                            )}

                            <div className="bg-gray-50 dark:bg-gray-900/40 p-3 rounded-2xl border border-gray-100/50 space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <p className="text-[8px] font-black text-gray-400 uppercase">Strength</p>
                                  <p className="text-[10px] font-bold">{results.details.strength}</p>
                                </div>
                                <div>
                                  <p className="text-[8px] font-black text-gray-400 uppercase">Manufacturer</p>
                                  <p className="text-[10px] font-bold">{results.details.mfg}</p>
                                </div>
                                <div>
                                  <p className="text-[8px] font-black text-gray-400 uppercase">Origin</p>
                                  <p className="text-[10px] font-bold">{results.details.origin}</p>
                                </div>
                                <div>
                                  <p className="text-[8px] font-black text-gray-400 uppercase">Category</p>
                                  <p className="text-[10px] font-bold">{results.details.category}</p>
                                </div>
                              </div>
                              <div className="pt-1 border-t border-gray-100/50">
                                <p className="text-[8px] font-black text-gray-400 uppercase">Dosage Instructions</p>
                                <p className="text-[10px] font-medium italic">"{results.details.dosage}"</p>
                              </div>
                            </div>

                            <div className="flex gap-3">
                              {branch.silk && (
                                <a href={`tel:${branch.silk}`} className="flex-1 bg-gray-50 dark:bg-gray-700 p-3 rounded-xl border border-gray-100 flex items-center justify-center gap-2 text-xs font-bold">
                                  <Phone className="w-4 h-4 text-green-500" /> Call
                                </a>
                              )}
                              <button 
                                onClick={() => setSelectedBranchForMap(branch)}
                                className="flex-1 bg-gray-50 dark:bg-gray-700 p-3 rounded-xl border border-gray-100 flex items-center justify-center gap-2 text-xs font-bold"
                              >
                                <Globe className="w-4 h-4 text-blue-500" /> Map
                              </button>
                              <button
                                onClick={() => {
                                  addToCart(branch);
                                  addRefillReminder(results.medicine);
                                }}
                                className="flex-[2] bg-[#e67e22] text-white p-3 rounded-xl text-xs font-black shadow-md shadow-orange-100 flex items-center justify-center gap-2"
                              >
                                <Plus className="w-4 h-4" /> Add to Cart
                              </button>
                            </div>
                          </motion.div>
                        ))
                      ) : (
                        <div className="w-full h-[400px] bg-gray-100 dark:bg-gray-900 rounded-[32px] overflow-hidden border border-gray-200 relative">
                          <iframe 
                            width="100%" 
                            height="100%" 
                            style={{ border: 0 }} 
                            loading="lazy" 
                            src={`https://maps.google.com/maps?q=Kenema+Pharmacy+Addis+Ababa&output=embed`}
                          ></iframe>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {!loading && searchTerm && !results && (
                  <div className="text-center py-12">
                    <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Search className="w-8 h-8 text-gray-300" />
                    </div>
                    <p className="text-gray-400 font-bold">No results found in Kenema branches.</p>
                  </div>
                )}
              </section>
              {/* Cart Summary Floating Button */}
              {cart.length > 0 && (
                <motion.div
                  initial={{ scale: 0, y: 50 }}
                  animate={{ scale: 1, y: 0 }}
                  className="fixed bottom-6 right-6 z-50"
                >
                  <button
                    onClick={handleReserve}
                    className="bg-[#27ae60] text-white p-4 rounded-full shadow-2xl flex items-center gap-3 font-black relative group"
                  >
                    <ShoppingCart className="w-6 h-6" />
                    <span className="hidden group-hover:block">Checkout ({cart.length})</span>
                    <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] w-6 h-6 rounded-full flex items-center justify-center border-2 border-white">
                      {cart.length}
                    </span>
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}

          {view === 'symptoms' && (
            <motion.div
              key="symptoms"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              className="p-4"
            >
              <div className="bg-[var(--card)] p-8 rounded-[40px] shadow-2xl glass-card">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-2xl font-black flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center">
                      <MessageSquare className="w-6 h-6" />
                    </div>
                    Symptom Checker
                  </h3>
                  <button onClick={() => setView('search')} className="text-gray-400 hover:text-gray-600">
                    <X className="w-6 h-6" />
                  </button>
                </div>

                <p className="text-sm text-gray-500 mb-6">Describe how you're feeling, and our AI will suggest common over-the-counter medications.</p>

                <div className="space-y-4">
                  <textarea
                    value={symptomInput}
                    onChange={(e) => setSymptomInput(e.target.value)}
                    placeholder="e.g., I have a sore throat and a slight fever..."
                    className="w-full h-32 p-4 bg-gray-50 dark:bg-gray-800 rounded-2xl border-2 border-gray-100 focus:border-blue-500 outline-none transition-all resize-none"
                  />
                  <button
                    onClick={handleSymptomCheck}
                    disabled={symptomLoading || !symptomInput.trim()}
                    className="w-full bg-blue-600 text-white p-4 rounded-2xl font-black shadow-lg shadow-blue-100 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {symptomLoading ? <Sparkles className="w-5 h-5 animate-spin" /> : "Check Symptoms"}
                  </button>
                </div>

                <AnimatePresence>
                  {symptomResult && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-8 p-6 bg-blue-50 dark:bg-blue-900/20 rounded-3xl border border-blue-100"
                    >
                      <p className="text-[10px] font-black text-blue-500 mb-2 uppercase tracking-widest">AI Analysis</p>
                      <div className="text-sm leading-relaxed prose dark:prose-invert">
                        {symptomResult}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {view === 'portal' && (
            <motion.div
              key="portal"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              className="p-6 space-y-6"
            >
              <div className="flex items-center gap-3">
                <button onClick={() => setView('search')} className="p-2 bg-gray-100 rounded-full">
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-xl font-black">Reservation Portal</h2>
              </div>

              <div className="bg-white dark:bg-gray-800 p-6 rounded-[32px] shadow-sm border border-orange-50 space-y-6">
                <div className="space-y-4">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Your Order</p>
                  {cart.map((item, idx) => (
                    <div key={idx} className="bg-orange-50 dark:bg-orange-900/20 p-4 rounded-2xl border-l-4 border-[#e67e22] flex justify-between items-center">
                      <div>
                        <p className="font-black text-sm">{item.medicine}</p>
                        <p className="text-[10px] text-gray-500">Kenema {item.branch.name}</p>
                      </div>
                      <button onClick={() => removeFromCart(idx)} className="text-red-500 p-2 hover:bg-red-50 rounded-full">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-black uppercase tracking-widest text-gray-400">Patient Full Name</label>
                    <input 
                      type="text" 
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Enter name as it appears on ID"
                      className="w-full p-4 bg-gray-50 dark:bg-gray-900 rounded-2xl border-none font-bold focus:ring-2 focus:ring-[#e67e22]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-black uppercase tracking-widest text-gray-400">Prescription</label>
                      <div className="relative">
                        <input 
                          type="file" 
                          onChange={(e) => handleFileChange(e, 'prescription')}
                          className="hidden" 
                          id="pres-upload" 
                          accept="image/*"
                        />
                        <label 
                          htmlFor="pres-upload"
                          className={`flex items-center justify-between p-4 rounded-2xl border-2 border-dashed border-gray-200 hover:border-[#e67e22] transition-all cursor-pointer ${prescriptionFile ? 'border-green-500 bg-green-50' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            <FileText className={`w-5 h-5 ${prescriptionFile ? 'text-green-500' : 'text-gray-400'}`} />
                            <span className="text-sm font-bold">{prescriptionFile ? 'Prescription Uploaded' : 'Upload Prescription'}</span>
                          </div>
                          <Upload className="w-4 h-4 text-gray-400" />
                        </label>
                        {previews.prescription && (
                          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mt-2 relative w-full h-32 rounded-2xl overflow-hidden border border-gray-100">
                            <img src={previews.prescription} className="w-full h-full object-cover" alt="Prescription Preview" />
                            <button onClick={() => handleFileChange({ target: { files: [] } } as any, 'prescription')} className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full"><X className="w-3 h-3" /></button>
                          </motion.div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-black uppercase tracking-widest text-gray-400">ID Card (National ID)</label>
                      <div className="relative">
                        <input 
                          type="file" 
                          onChange={(e) => handleFileChange(e, 'id')}
                          className="hidden" 
                          id="id-upload" 
                          accept="image/*"
                        />
                        <label 
                          htmlFor="id-upload"
                          className={`flex items-center justify-between p-4 rounded-2xl border-2 border-dashed border-gray-200 hover:border-[#e67e22] transition-all cursor-pointer ${idFile ? 'border-green-500 bg-green-50' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            <ShieldCheck className={`w-5 h-5 ${idFile ? 'text-green-500' : 'text-gray-400'}`} />
                            <span className="text-sm font-bold">{idFile ? 'ID Uploaded' : 'Upload ID Card'}</span>
                          </div>
                          <Upload className="w-4 h-4 text-gray-400" />
                        </label>
                        {previews.id && (
                          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mt-2 relative w-full h-32 rounded-2xl overflow-hidden border border-gray-100">
                            <img src={previews.id} className="w-full h-full object-cover" alt="ID Preview" />
                            <button onClick={() => handleFileChange({ target: { files: [] } } as any, 'id')} className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full"><X className="w-3 h-3" /></button>
                          </motion.div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-black uppercase tracking-widest text-gray-400">Insurance (TenaMedin)</label>
                      <div className="relative">
                        <input 
                          type="file" 
                          onChange={(e) => handleFileChange(e, 'insurance')}
                          className="hidden" 
                          id="ins-upload" 
                          accept="image/*"
                        />
                        <label 
                          htmlFor="ins-upload"
                          className={`flex items-center justify-between p-4 rounded-2xl border-2 border-dashed border-gray-200 hover:border-[#e67e22] transition-all cursor-pointer ${insuranceFile ? 'border-green-500 bg-green-50' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            <Activity className={`w-5 h-5 ${insuranceFile ? 'text-green-500' : 'text-gray-400'}`} />
                            <span className="text-sm font-bold">{insuranceFile ? 'Insurance Uploaded' : 'Upload Insurance'}</span>
                          </div>
                          <Upload className="w-4 h-4 text-gray-400" />
                        </label>
                        {previews.insurance && (
                          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mt-2 relative w-full h-32 rounded-2xl overflow-hidden border border-gray-100">
                            <img src={previews.insurance} className="w-full h-full object-cover" alt="Insurance Preview" />
                            <button onClick={() => handleFileChange({ target: { files: [] } } as any, 'insurance')} className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full"><X className="w-3 h-3" /></button>
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={handleFinalSubmit}
                    disabled={validating || !prescriptionFile || !idFile || !insuranceFile || !patientName.trim() || cart.length === 0}
                    className="w-full bg-[#e67e22] text-white p-5 rounded-[24px] font-black text-lg shadow-xl shadow-orange-100 flex items-center justify-center gap-3 hover:bg-[#d35400] disabled:opacity-50 transition-all"
                  >
                    {validating ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        Verifying & Reserving...
                      </>
                    ) : (
                      <>
                        Confirm Reservation
                        <CheckCircle2 className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {view === 'success' && (
            <motion.div
              key="success"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md"
            >
              <motion.div 
                initial={{ scale: 0.8, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-white dark:bg-gray-900 w-full max-w-sm p-10 rounded-[48px] text-center shadow-2xl relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[#e67e22] via-[#27ae60] to-[#3498db]"></div>
                
                <div className="w-24 h-24 bg-green-50 text-green-500 rounded-full flex items-center justify-center text-5xl mx-auto mb-8 shadow-inner">
                  ✓
                </div>
                <h2 className="text-3xl font-black mb-2 tracking-tight">Success!</h2>
                <p className="text-gray-400 text-sm font-medium mb-8">
                  Your reservation is confirmed. Show this ticket at the counter.
                </p>
                
                <div className="bg-gray-50 dark:bg-gray-800 border-2 border-dashed border-gray-200 p-6 rounded-3xl mb-8 relative">
                  <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-white dark:bg-gray-900 rounded-full"></div>
                  <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-white dark:bg-gray-900 rounded-full"></div>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-gray-400 font-black">Reservation Ticket</span>
                  <div className="font-mono text-3xl font-black text-[#e67e22] mt-2">
                    {ticketId}
                  </div>
                </div>

                <div className="space-y-4">
                  <button
                    onClick={() => alert('Ticket saved to gallery!')}
                    className="w-full bg-black text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 active:scale-95 transition-all"
                  >
                    <Download className="w-5 h-5" />
                    Download Ticket
                  </button>
                  <button
                    onClick={resetApp}
                    className="w-full text-gray-400 py-2 font-black text-sm"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Global Loading Overlay */}
      {loading && view !== 'search' && (
        <div className="fixed inset-0 bg-black/60 z-[9999] flex flex-col items-center justify-center backdrop-blur-sm">
          <div className="spiral-loader"></div>
          {scanning && <p className="text-white font-black mt-6 tracking-widest">AI SCANNING...</p>}
        </div>
      )}
      {/* Map Modal */}
      <AnimatePresence>
        {selectedBranchForMap && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10002] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setSelectedBranchForMap(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-gray-900 w-full max-w-lg rounded-[32px] overflow-hidden shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                <div>
                  <h3 className="font-black text-lg">Kenema {selectedBranchForMap.name}</h3>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{selectedBranchForMap.location}</p>
                </div>
                <button 
                  onClick={() => setSelectedBranchForMap(null)}
                  className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full hover:bg-gray-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="aspect-video w-full bg-gray-100 relative">
                <iframe 
                  width="100%" 
                  height="100%" 
                  style={{ border: 0 }} 
                  loading="lazy" 
                  src={`https://maps.google.com/maps?q=${encodeURIComponent("Kenema Pharmacy " + selectedBranchForMap.name + " Addis Ababa")}&output=embed`}
                ></iframe>
              </div>
              <div className="p-6 flex gap-3">
                <a 
                  href={selectedBranchForMap.mapUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex-1 bg-blue-500 text-white p-4 rounded-2xl font-black text-center shadow-lg shadow-blue-100 flex items-center justify-center gap-2"
                >
                  <Globe className="w-5 h-5" /> Open in Google Maps
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
