import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Mic, MicOff, Plus, BarChart3, List, Home, Trash2, DollarSign, AlertCircle, CheckCircle2, Download, FileText, Menu, X, Wallet, FolderPlus, User, LogOut } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, OAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, addDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';

// --- CONFIGURAÇÃO DO FIREBASE ---
// Configuração ligada ao seu projeto 'contabj-web'
const myFirebaseConfig = {
  apiKey: "AIzaSyBr2iKfpzYCYX8yZzFnuzImUggPWQbA9ZE",
  authDomain: "contabj-web.firebaseapp.com",
  projectId: "contabj-web",
  storageBucket: "contabj-web.firebasestorage.app",
  messagingSenderId: "810440412224",
  appId: "1:810440412224:web:cf0d37375e258b22ba23a5"
};

// Lógica híbrida: Usa o Firebase do ambiente de preview se existir, senão usa o seu
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : myFirebaseConfig;
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'contabj';

// --- ÍCONES SVG PERSONALIZADOS (Google e Apple) ---
const GoogleIcon = () => (
  <svg viewBox="0 0 488 512" className="w-4 h-4 mr-2" fill="currentColor">
    <path d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"/>
  </svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 384 512" className="w-4 h-4 mr-2" fill="currentColor">
    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/>
  </svg>
);

export default function App() {
  // --- ESTADOS DA APLICAÇÃO ---
  const [expenses, setExpenses] = useState([]);
  const [wallets, setWallets] = useState([{ id: 'default', name: 'Pessoal' }]);
  const [activeWalletId, setActiveWalletId] = useState('default');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');
  const [currentView, setCurrentView] = useState('home'); // 'home', 'history', 'reports'

  // Estado do Perfil de Utilizador
  const [user, setUser] = useState(null);

  // --- AUTENTICAÇÃO FIREBASE ---
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else if (typeof __firebase_config !== 'undefined') {
        await signInAnonymously(auth);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // --- SINCRONIZAÇÃO DE DADOS FIRESTORE ---
  useEffect(() => {
    if (!user) {
      setExpenses([]);
      setWallets([{ id: 'default', name: 'Pessoal' }]);
      return;
    }

    // Sincroniza Carteiras
    const walletsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'wallets');
    const unsubWallets = onSnapshot(walletsRef, (snapshot) => {
      const fetchedWallets = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      if (fetchedWallets.length === 0) {
        setDoc(doc(walletsRef, 'default'), { name: 'Pessoal' });
      } else {
        setWallets(fetchedWallets);
      }
    }, (error) => console.error("Erro wallets:", error));

    // Sincroniza Gastos
    const expensesRef = collection(db, 'artifacts', appId, 'users', user.uid, 'expenses');
    const unsubExpenses = onSnapshot(expensesRef, (snapshot) => {
      const fetchedExpenses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      // Ordena em memória
      fetchedExpenses.sort((a, b) => new Date(b.date) - new Date(a.date));
      setExpenses(fetchedExpenses);
    }, (error) => console.error("Erro expenses:", error));

    return () => {
      unsubWallets();
      unsubExpenses();
    };
  }, [user]);
  
  // Estado para Filtros
  const [filterType, setFilterType] = useState('all');
  
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Estados para Gravação de Voz e UI
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState(null);
  
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualAmount, setManualAmount] = useState('');
  const [manualDesc, setManualDesc] = useState('');

  const recognitionRef = useRef(null);

  // --- INICIALIZAÇÃO DO RECONHECIMENTO DE VOZ ---
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.lang = 'pt-BR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
        setFeedbackMsg(null);
      };

      recognition.onresult = (event) => {
        const currentText = event.results[0][0].transcript;
        setTranscript(currentText);
        processSpeech(currentText);
      };

      recognition.onerror = (event) => {
        console.error('Erro de reconhecimento:', event.error);
        setFeedbackMsg({ type: 'error', text: 'Não entendi. Tente novamente ou digite.' });
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    } else {
      setFeedbackMsg({ type: 'error', text: 'O seu navegador não suporta reconhecimento de voz.' });
    }
  }, []);

  // --- AUTENTICAÇÃO REAL (FIREBASE) ---
  const handleGoogleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setFeedbackMsg({ type: 'success', text: 'Login com Google realizado com sucesso!' });
    } catch (error) {
      console.error(error);
      setFeedbackMsg({ type: 'error', text: 'Erro ao fazer login com Google. Verifique se ativou a autenticação no Firebase.' });
    }
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleAppleLogin = async () => {
    try {
      const provider = new OAuthProvider('apple.com');
      await signInWithPopup(auth, provider);
      setFeedbackMsg({ type: 'success', text: 'Login com Apple realizado com sucesso!' });
    } catch (error) {
      console.error(error);
      setFeedbackMsg({ type: 'error', text: 'Erro ao fazer login com Apple.' });
    }
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setFeedbackMsg({ type: 'success', text: 'Terminou a sessão com sucesso.' });
    } catch (error) {
      console.error(error);
    }
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  // --- PROCESSAMENTO DO TEXTO DA VOZ ---
  const processSpeech = (text) => {
    const cleanedText = text.toLowerCase().replace(/r\$|reais/g, '').trim();
    const match = cleanedText.match(/(\d+(?:[.,]\d+)?)/);

    if (match) {
      let amountStr = match[1].replace(',', '.');
      let amount = parseFloat(amountStr);
      let description = text.replace(match[0], '').replace(/reais|de/gi, '').trim();
      description = description.charAt(0).toUpperCase() + description.slice(1);

      if (!description) description = "Despesa Variada";

      addExpense(amount, description);
    } else {
      setFeedbackMsg({ 
        type: 'error', 
        text: `Não consegui identificar um valor em: "${text}". Tente adicionar manualmente.` 
      });
      setManualDesc(text); 
      setShowManualForm(true);
    }
  };

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      recognitionRef.current?.start();
    }
  };

  // --- FUNÇÕES DE CRUD ---
  const handleAddWallet = async (e) => {
    e.preventDefault();
    if (!newWalletName.trim()) return;
    if (!user) {
      setFeedbackMsg({ type: 'error', text: 'Inicie sessão para criar carteiras.' });
      setTimeout(() => setFeedbackMsg(null), 3000);
      return;
    }

    const walletsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'wallets');
    const docRef = await addDoc(walletsRef, { name: newWalletName.trim() });
    
    setActiveWalletId(docRef.id);
    setNewWalletName('');
    setIsSidebarOpen(false);
    setFeedbackMsg({ type: 'success', text: `Carteira "${newWalletName.trim()}" criada!` });
    setTimeout(() => setFeedbackMsg(null), 3000);
  };

  const addExpense = async (amount, description) => {
    if (!user) {
      setFeedbackMsg({ type: 'error', text: 'Inicie sessão para guardar despesas.' });
      setTimeout(() => setFeedbackMsg(null), 3000);
      return;
    }

    const expensesRef = collection(db, 'artifacts', appId, 'users', user.uid, 'expenses');
    await addDoc(expensesRef, {
      walletId: activeWalletId,
      amount,
      description,
      date: new Date().toISOString()
    });
    
    const walletName = wallets.find(w => w.id === activeWalletId)?.name || 'Pessoal';
    setFeedbackMsg({ type: 'success', text: `${formatCurrency(amount)} guardado em ${walletName}!` });
    
    setTimeout(() => setFeedbackMsg(null), 3000);
    setShowManualForm(false);
    setManualAmount('');
    setManualDesc('');
    setTranscript('');
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualAmount || isNaN(manualAmount)) return;
    addExpense(parseFloat(manualAmount), manualDesc || 'Despesa Variada');
  };

  const deleteExpense = async (id) => {
    if (!user) return;
    const expenseDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'expenses', id);
    await deleteDoc(expenseDoc);
  };

  // --- HELPERS E CÁLCULOS ---
  const formatCurrency = (value) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  const formatDate = (dateString) => {
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(dateString));
  };

  // --- FILTRAGEM POR CARTEIRA ATIVA ---
  const currentWalletExpenses = useMemo(() => {
    return expenses.filter(exp => exp.walletId === activeWalletId);
  }, [expenses, activeWalletId]);

  // --- FILTRO GLOBAL (HISTÓRICO E RELATÓRIOS) ---
  const filteredExpenses = useMemo(() => {
    const now = new Date();
    return currentWalletExpenses.filter(exp => {
      if (filterType === 'all') return true;
      
      const expDate = new Date(exp.date);
      
      if (filterType === 'week') {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(now.getDate() - 7);
        return expDate >= sevenDaysAgo && expDate <= now;
      }
      
      if (filterType === 'month') {
        if (!filterMonth) return true;
        const [year, month] = filterMonth.split('-');
        return expDate.getFullYear() === parseInt(year) && expDate.getMonth() === parseInt(month) - 1;
      }
      
      if (filterType === 'period') {
        let isValid = true;
        if (filterStartDate) {
          const start = new Date(`${filterStartDate}T00:00:00`);
          isValid = isValid && expDate >= start;
        }
        if (filterEndDate) {
          const end = new Date(`${filterEndDate}T23:59:59`);
          isValid = isValid && expDate <= end;
        }
        return isValid;
      }
      
      return true;
    });
  }, [currentWalletExpenses, filterType, filterMonth, filterStartDate, filterEndDate]);

  // --- EXPORTAÇÃO DE DADOS ---
  const exportCSV = () => {
    const headers = ['Data', 'Descrição', 'Valor (R$)'];
    const rows = filteredExpenses.map(exp => {
      const date = new Date(exp.date).toLocaleDateString('pt-BR');
      const desc = `"${exp.description.replace(/"/g, '""')}"`;
      const amount = exp.amount.toString().replace('.', ',');
      return `${date};${desc};${amount}`;
    });
    
    const csvContent = "\uFEFF" + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `ContaBJ_Relatorio_${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportPDF = () => {
    const generate = () => {
      const element = document.createElement('div');
      element.innerHTML = `
        <div style="padding: 30px; font-family: sans-serif; color: #333;">
          <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 25px;">
            <div>
              <h1 style="color: #0d0d0d; margin: 0; margin-bottom: 4px;">ContaBJ - Gestão de Gastos</h1>
              <p style="color: #64748b; margin: 0; font-size: 14px;">O seu controlo de finanças pessoais.</p>
            </div>
          </div>
          <h2 style="color: #64748b; margin-top: 0; margin-bottom: 30px; font-size: 16px; border-top: 1px solid #e2e8f0; padding-top: 20px;">Relatório de Gastos Detalhado</h2>
          <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 14px;">
            <thead>
              <tr style="border-bottom: 2px solid #e2e8f0; color: #64748b;">
                <th style="padding: 10px 5px;">Data</th>
                <th style="padding: 10px 5px;">Descrição</th>
                <th style="padding: 10px 5px; text-align: right;">Valor</th>
              </tr>
            </thead>
            <tbody>
              ${filteredExpenses.map(exp => `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                  <td style="padding: 10px 5px; color: #475569;">${new Date(exp.date).toLocaleDateString('pt-BR')}</td>
                  <td style="padding: 10px 5px; color: #1e293b; font-weight: 500;">${exp.description}</td>
                  <td style="padding: 10px 5px; text-align: right; color: #0d0d0d; font-weight: bold;">${formatCurrency(exp.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2" style="padding: 15px 5px; text-align: right; font-weight: bold; color: #64748b;">Total do Período:</td>
                <td style="padding: 15px 5px; text-align: right; font-weight: bold; color: #0d0d0d; font-size: 16px;">
                  ${formatCurrency(filteredExpenses.reduce((acc, exp) => acc + exp.amount, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
          <p style="margin-top: 30px; font-size: 12px; color: #94a3b8; text-align: center;">
            Gerado em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}
          </p>
        </div>
      `;

      const opt = {
        margin:       10,
        filename:     `ContaBJ_Relatorio_${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      window.html2pdf().set(opt).from(element).save();
    };

    if (!window.html2pdf) {
      setFeedbackMsg({ type: 'success', text: 'Preparando PDF, aguarde um instante...' });
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      script.onload = () => {
        generate();
        setTimeout(() => setFeedbackMsg(null), 3000);
      };
      script.onerror = () => {
        setFeedbackMsg({ type: 'error', text: 'Erro ao carregar gerador de PDF. Verifique a sua ligação.' });
      };
      document.head.appendChild(script);
    } else {
      generate();
    }
  };

  const monthlyTotal = useMemo(() => {
    const now = new Date();
    return currentWalletExpenses.reduce((acc, exp) => {
      const expDate = new Date(exp.date);
      if (expDate.getMonth() === now.getMonth() && expDate.getFullYear() === now.getFullYear()) {
        return acc + exp.amount;
      }
      return acc;
    }, 0);
  }, [currentWalletExpenses]);

  const filteredTotal = useMemo(() => {
    return filteredExpenses.reduce((acc, exp) => acc + exp.amount, 0);
  }, [filteredExpenses]);

  const maxExpense = useMemo(() => {
    return filteredExpenses.length > 0 ? Math.max(...filteredExpenses.map(exp => exp.amount)) : 0;
  }, [filteredExpenses]);

  const chartData = useMemo(() => {
    const grouped = {};
    
    filteredExpenses.forEach(exp => {
      const dateStr = new Date(exp.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      if (!grouped[dateStr]) {
        grouped[dateStr] = { 
          day: dateStr, 
          amount: 0, 
          sortDate: new Date(exp.date).setHours(0,0,0,0) 
        };
      }
      grouped[dateStr].amount += exp.amount;
    });

    const sorted = Object.values(grouped).sort((a, b) => a.sortDate - b.sortDate);
    const displayData = sorted.slice(-14);
    const maxAmount = Math.max(...displayData.map(d => d.amount), 1); 
    
    return displayData.map(d => ({ ...d, height: `${(d.amount / maxAmount) * 100}%` }));
  }, [filteredExpenses]);


  // --- COMPONENTES DE INTERFACE ---
  const renderFiltersUI = () => (
    <div className="print:hidden">
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        <button onClick={() => setFilterType('all')} className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${filterType === 'all' ? 'bg-[#ffc107] text-[#0d0d0d] shadow-[0_0_10px_rgba(255,193,7,0.3)]' : 'bg-[#1a1a1a] text-[#eaeaea] border border-[#333] hover:bg-[#2a2a2a]'}`}>Tudo</button>
        <button onClick={() => setFilterType('week')} className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${filterType === 'week' ? 'bg-[#ffc107] text-[#0d0d0d] shadow-[0_0_10px_rgba(255,193,7,0.3)]' : 'bg-[#1a1a1a] text-[#eaeaea] border border-[#333] hover:bg-[#2a2a2a]'}`}>Semana</button>
        <button onClick={() => setFilterType('month')} className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${filterType === 'month' ? 'bg-[#ffc107] text-[#0d0d0d] shadow-[0_0_10px_rgba(255,193,7,0.3)]' : 'bg-[#1a1a1a] text-[#eaeaea] border border-[#333] hover:bg-[#2a2a2a]'}`}>Por Mês</button>
        <button onClick={() => setFilterType('period')} className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${filterType === 'period' ? 'bg-[#ffc107] text-[#0d0d0d] shadow-[0_0_10px_rgba(255,193,7,0.3)]' : 'bg-[#1a1a1a] text-[#eaeaea] border border-[#333] hover:bg-[#2a2a2a]'}`}>Período</button>
      </div>

      {filterType === 'month' && (
        <div className="mb-6 animate-in slide-in-from-top-2">
          <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase mb-2">Selecione o Mês</label>
          <input 
            type="month" 
            value={filterMonth} 
            onChange={e => setFilterMonth(e.target.value)} 
            className="w-full p-3 border border-[#333] rounded-xl bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] outline-none transition-all" 
            style={{ colorScheme: 'dark' }}
          />
        </div>
      )}

      {filterType === 'period' && (
        <div className="mb-6 flex gap-3 animate-in slide-in-from-top-2">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase mb-2">De</label>
            <input 
              type="date" 
              value={filterStartDate} 
              onChange={e => setFilterStartDate(e.target.value)} 
              className="w-full p-3 border border-[#333] rounded-xl bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] outline-none transition-all text-sm" 
              style={{ colorScheme: 'dark' }}
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase mb-2">Até</label>
            <input 
              type="date" 
              value={filterEndDate} 
              onChange={e => setFilterEndDate(e.target.value)} 
              className="w-full p-3 border border-[#333] rounded-xl bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] outline-none transition-all text-sm" 
              style={{ colorScheme: 'dark' }}
            />
          </div>
        </div>
      )}
    </div>
  );

  const renderHome = () => (
    <div className="flex flex-col items-center justify-center h-full px-4 pt-6 pb-24 space-y-8 animate-in fade-in zoom-in-95 duration-300">
      
      <div className="text-center space-y-2 w-full max-w-sm">
        <h2 className="text-[#eaeaea]/60 font-medium">Gasto no Mês</h2>
        <p className="text-4xl font-bold text-[#eaeaea] tracking-tight">{formatCurrency(monthlyTotal)}</p>
      </div>

      {feedbackMsg && (
        <div className={`p-4 rounded-xl flex items-center gap-3 w-full max-w-sm text-sm border ${feedbackMsg.type === 'success' ? 'bg-[#ffc107]/10 text-[#ffc107] border-[#ffc107]/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
          {feedbackMsg.type === 'success' ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
          <p>{feedbackMsg.text}</p>
        </div>
      )}

      {/* Botão de Gravação */}
      <div className="relative flex flex-col items-center">
        <button
          onClick={toggleListen}
          className={`relative z-10 flex items-center justify-center w-28 h-28 rounded-full shadow-lg transition-all duration-300 ${
            isListening ? 'bg-red-500 scale-110 shadow-[0_0_30px_rgba(239,68,68,0.6)]' : 'bg-[#ffc107] hover:bg-[#e0a800] shadow-[0_0_25px_rgba(255,193,7,0.3)] hover:scale-105'
          }`}
        >
          {isListening ? <Mic className="w-12 h-12 text-white animate-pulse" /> : <Mic className="w-12 h-12 text-[#0d0d0d]" />}
        </button>
        
        {isListening && (
          <>
             <div className="absolute inset-0 bg-red-400 rounded-full animate-ping opacity-75"></div>
             <div className="absolute -inset-4 bg-red-300 rounded-full animate-pulse opacity-50 z-0"></div>
          </>
        )}
        
        <p className="mt-8 text-[#eaeaea]/60 font-medium h-6">
          {isListening ? "A ouvir... (Ex: '100 Abastecimento')" : "Toque para ditar um gasto"}
        </p>
        {transcript && isListening && (
           <p className="mt-2 text-sm text-[#ffc107] italic">"{transcript}"</p>
        )}
      </div>

      <div className="w-full max-w-sm pt-4 border-t border-[#1a1a1a]">
        <button 
          onClick={() => setShowManualForm(!showManualForm)}
          className="flex items-center justify-center w-full gap-2 text-[#ffc107] font-medium p-3 rounded-xl hover:bg-[#ffc107]/10 transition-colors border border-transparent hover:border-[#ffc107]/30"
        >
          <Plus className="w-5 h-5" /> Adicionar Manualmente
        </button>

        {showManualForm && (
          <form onSubmit={handleManualSubmit} className="mt-4 p-5 bg-[#1a1a1a] border border-[#2a2a2a] rounded-2xl space-y-4 animate-in slide-in-from-top-4 shadow-xl">
            <div>
              <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase tracking-wider mb-2">Valor (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                required
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="w-full p-3 rounded-xl border-[#333] border bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] focus:border-[#ffc107] outline-none transition-all placeholder:text-gray-600"
                placeholder="0.00"
              />
            </div>
            <div>
               <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase tracking-wider mb-2">Descrição</label>
              <input 
                type="text" 
                required
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                className="w-full p-3 rounded-xl border-[#333] border bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] focus:border-[#ffc107] outline-none transition-all placeholder:text-gray-600"
                placeholder="Ex: Abastecimento"
              />
            </div>
            <button type="submit" className="w-full bg-[#ffc107] text-[#0d0d0d] font-bold py-3 rounded-xl hover:bg-[#e0a800] transition-colors shadow-[0_0_15px_rgba(255,193,7,0.2)]">
              Guardar Gasto
            </button>
          </form>
        )}
      </div>
    </div>
  );

  const renderHistory = () => (
    <div className="px-4 pt-6 pb-24 h-full overflow-y-auto animate-in fade-in slide-in-from-right-8 duration-300">
      <h2 className="text-2xl font-bold text-[#eaeaea] mb-4">Histórico</h2>
      
      {renderFiltersUI()}

      {filteredExpenses.length === 0 ? (
        <div className="text-center text-[#eaeaea]/40 mt-12">
          <List className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>Nenhuma despesa encontrada neste período.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredExpenses.map((expense) => (
            <div key={expense.id} className="bg-[#1a1a1a] p-4 rounded-2xl border border-[#2a2a2a] flex items-center justify-between group hover:border-[#ffc107]/50 hover:shadow-[0_0_15px_rgba(255,193,7,0.1)] transition-all">
              <div className="flex items-center gap-4">
                <div className="bg-[#ffc107]/10 p-3 rounded-full text-[#ffc107]">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-[#eaeaea]">{expense.description}</h3>
                  <p className="text-xs text-[#eaeaea]/50">{formatDate(expense.date)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-[#eaeaea] tracking-wide">{formatCurrency(expense.amount)}</span>
                <button 
                  onClick={() => deleteExpense(expense.id)}
                  className="p-2 text-[#eaeaea]/30 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                  title="Apagar"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderReports = () => (
    <div className="px-4 pt-6 pb-24 h-full overflow-y-auto animate-in fade-in slide-in-from-left-8 duration-300 print:pb-0 print:overflow-visible">
      <h2 className="text-2xl font-bold text-[#eaeaea] mb-6 print:hidden">Relatórios</h2>

      {renderFiltersUI()}

      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-gradient-to-br from-[#ffc107] to-[#e0a800] p-5 rounded-3xl text-[#0d0d0d] shadow-[0_0_20px_rgba(255,193,7,0.3)] flex flex-col justify-between min-h-[110px]">
          <p className="text-[#0d0d0d]/70 text-sm font-semibold mb-1">Total do Período</p>
          <p className="text-2xl font-bold tracking-tight">{formatCurrency(filteredTotal)}</p>
        </div>
        <div className="bg-[#1a1a1a] p-5 rounded-3xl border border-[#333] shadow-sm flex flex-col justify-between min-h-[110px]">
          <p className="text-[#eaeaea]/60 text-sm font-medium mb-1">Maior Gasto</p>
          <p className="text-2xl font-bold text-[#eaeaea] tracking-tight">{formatCurrency(maxExpense)}</p>
        </div>
      </div>

      <div className="bg-[#1a1a1a] p-6 rounded-3xl border border-[#333] mb-6 shadow-sm">
        <h3 className="font-semibold text-[#eaeaea] mb-6">Evolução dos Gastos</h3>
        
        {chartData.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-[#eaeaea]/40 text-sm">
            Sem dados para o período selecionado.
          </div>
        ) : (
          <div className="h-48 flex items-end gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            {chartData.map((data, index) => (
              <div key={index} className="flex flex-col items-center flex-1 min-w-[32px] group h-full justify-end">
                <div className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-semibold text-[#ffc107] mb-2 absolute -mt-6 bg-[#0d0d0d] px-2 py-1 rounded-md border border-[#333] z-10 whitespace-nowrap">
                  {formatCurrency(data.amount)}
                </div>
                
                <div className="w-full bg-[#0d0d0d] rounded-t-md relative flex items-end justify-center" style={{ height: 'calc(100% - 24px)' }}>
                  <div 
                    className="w-full bg-[#ffc107] rounded-t-md transition-all duration-700 ease-out hover:bg-[#e0a800] group-hover:shadow-[0_0_10px_rgba(255,193,7,0.5)]"
                    style={{ height: data.amount > 0 ? data.height : '4px' }}
                  ></div>
                </div>
                <span className="text-[10px] text-[#eaeaea]/60 mt-2 font-medium truncate w-full text-center">{data.day}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 print:hidden">
        <h3 className="font-semibold text-[#eaeaea] mb-4">Exportar Dados</h3>
        <div className="grid grid-cols-2 gap-4">
          <button 
            onClick={exportCSV} 
            className="flex flex-col items-center justify-center p-4 bg-[#1a1a1a] text-[#ffc107] rounded-3xl hover:bg-[#ffc107]/10 transition-colors border border-[#333] hover:border-[#ffc107]/50 shadow-sm"
          >
            <Download className="w-7 h-7 mb-2" />
            <span className="text-sm font-semibold">Planilha (CSV)</span>
          </button>
          <button 
            onClick={exportPDF} 
            className="flex flex-col items-center justify-center p-4 bg-[#1a1a1a] text-[#ffc107] rounded-3xl hover:bg-[#ffc107]/10 transition-colors border border-[#333] hover:border-[#ffc107]/50 shadow-sm"
          >
            <FileText className="w-7 h-7 mb-2" />
            <span className="text-sm font-semibold">Guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="hidden print:block mt-8">
        <h3 className="text-xl font-bold text-slate-800 mb-4 border-b pb-2">Detalhes Completos</h3>
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="text-gray-500 border-b-2 border-gray-200">
              <th className="py-2">Data</th>
              <th className="py-2">Descrição</th>
              <th className="py-2 text-right">Valor</th>
            </tr>
          </thead>
          <tbody>
            {filteredExpenses.map(exp => (
              <tr key={exp.id} className="border-b border-gray-100">
                <td className="py-2">{new Date(exp.date).toLocaleDateString('pt-BR')}</td>
                <td className="py-2">{exp.description}</td>
                <td className="py-2 text-right font-medium">{formatCurrency(exp.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0d0d0d] font-sans text-[#eaeaea] flex justify-center print:bg-white">
      <div className="w-full max-w-md bg-[#0d0d0d] h-screen relative overflow-hidden flex flex-col print:shadow-none print:h-auto print:overflow-visible print:max-w-none shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        
        {/* Top Bar */}
        <div className="pt-8 pb-4 px-6 bg-[#0d0d0d]/90 backdrop-blur-md sticky top-0 z-20 print:static print:bg-white print:pb-8 border-b border-[#1a1a1a] flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold text-[#eaeaea] flex items-center gap-2">
              <Mic className="w-5 h-5 text-[#ffc107] print:hidden shrink-0" />
              <span className="truncate">ContaBJ</span>
            </h1>
            <p className="text-xs text-[#ffc107] mt-1 print:hidden flex items-center gap-1 font-medium tracking-wide">
              <Wallet className="w-3 h-3" /> {wallets.find(w => w.id === activeWalletId)?.name || 'Pessoal'}
            </p>
          </div>
          <button onClick={() => setIsSidebarOpen(true)} className="p-2 bg-[#1a1a1a] text-[#eaeaea] rounded-xl border border-[#333] hover:bg-[#2a2a2a] transition-colors print:hidden">
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Menu Lateral (Sidebar) */}
        {isSidebarOpen && (
          <div className="fixed inset-0 z-50 flex print:hidden">
            <div 
              className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-in fade-in"
              onClick={() => setIsSidebarOpen(false)}
            ></div>
            
            <div className="relative w-72 max-w-[80%] bg-[#0d0d0d] h-full shadow-[20px_0_50px_rgba(0,0,0,0.5)] flex flex-col animate-in slide-in-from-left duration-300 border-r border-[#1a1a1a]">
              
              {/* HEADER DO MENU: Perfil do Utilizador */}
              <div className="p-6 border-b border-[#1a1a1a] bg-[#1a1a1a]/40">
                <div className="flex justify-between items-start mb-5">
                  <h2 className="text-lg font-bold text-[#eaeaea] flex items-center gap-2">
                    <User className="w-5 h-5 text-[#ffc107]" /> 
                    O meu Perfil
                  </h2>
                  <button onClick={() => setIsSidebarOpen(false)} className="p-2 text-[#eaeaea]/60 hover:text-[#eaeaea] bg-[#0d0d0d] rounded-lg border border-[#333]">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {!user ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[#eaeaea]/50 mb-3">Inicie sessão para sincronizar os dados na nuvem.</p>
                    <button onClick={handleGoogleLogin} className="w-full flex items-center justify-center bg-white text-black py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-colors shadow-sm">
                      <GoogleIcon /> Continuar com Google
                    </button>
                    <button onClick={handleAppleLogin} className="w-full flex items-center justify-center bg-black text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-900 border border-[#333] transition-colors shadow-sm">
                      <AppleIcon /> Continuar com Apple
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img 
                        src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'Utilizador')}&background=ffc107&color=0d0d0d&bold=true`} 
                        alt="Avatar" 
                        className="w-10 h-10 rounded-full border-2 border-[#ffc107] shadow-[0_0_10px_rgba(255,193,7,0.3)]" 
                      />
                      <div>
                        <p className="text-sm font-bold text-[#eaeaea] truncate max-w-[120px]">
                          {user.displayName || 'Utilizador'}
                        </p>
                        <p className="text-[10px] text-[#eaeaea]/50 truncate max-w-[120px]">
                          {user.email || 'Conta sincronizada'}
                        </p>
                      </div>
                    </div>
                    <button onClick={handleLogout} className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors border border-transparent hover:border-red-400/20" title="Sair da Conta">
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* LISTA DE CARTEIRAS */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 pt-6">
                <p className="text-xs font-semibold text-[#eaeaea]/40 uppercase tracking-wider mb-2 px-1 flex items-center gap-2">
                   <FolderPlus className="w-4 h-4 text-[#ffc107]" /> Carteiras
                </p>
                {wallets.map(wallet => (
                  <button 
                    key={wallet.id}
                    onClick={() => {
                      setActiveWalletId(wallet.id);
                      setIsSidebarOpen(false);
                    }}
                    className={`w-full text-left p-4 rounded-2xl flex items-center justify-between transition-all border ${
                      activeWalletId === wallet.id 
                        ? 'bg-[#ffc107]/10 border-[#ffc107]/50 text-[#ffc107] shadow-[0_0_15px_rgba(255,193,7,0.1)]' 
                        : 'bg-[#1a1a1a] border-[#333] text-[#eaeaea] hover:border-[#eaeaea]/30'
                    }`}
                  >
                    <span className="font-medium flex items-center gap-3">
                      <Wallet className="w-4 h-4" /> {wallet.name}
                    </span>
                    {activeWalletId === wallet.id && <CheckCircle2 className="w-4 h-4" />}
                  </button>
                ))}
              </div>

              {/* ADICIONAR NOVA CARTEIRA */}
              <div className="p-4 border-t border-[#1a1a1a] bg-[#1a1a1a]/30">
                <form onSubmit={handleAddWallet} className="space-y-3">
                  <label className="block text-xs font-semibold text-[#eaeaea]/60 uppercase tracking-wider pl-1">Nova Carteira / Evento</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={newWalletName}
                      onChange={e => setNewWalletName(e.target.value)}
                      placeholder="Ex: Viagem, Pessoal..."
                      className="flex-1 p-3 rounded-xl border-[#333] border bg-[#0d0d0d] text-[#eaeaea] focus:ring-2 focus:ring-[#ffc107] focus:border-[#ffc107] outline-none transition-all placeholder:text-gray-600 text-sm"
                      required
                    />
                    <button type="submit" className="bg-[#ffc107] text-[#0d0d0d] p-3 rounded-xl hover:bg-[#e0a800] transition-colors shadow-[0_0_10px_rgba(255,193,7,0.2)]">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Conteúdo Principal */}
        <main className="flex-1 overflow-x-hidden print:overflow-visible">
          {currentView === 'home' && renderHome()}
          {currentView === 'history' && renderHistory()}
          {currentView === 'reports' && renderReports()}
        </main>

        {/* Bottom Navigation */}
        <nav className="absolute bottom-0 w-full bg-[#1a1a1a] border-t border-[#2a2a2a] px-6 py-4 flex justify-between items-center z-20 pb-safe print:hidden rounded-t-[2rem] shadow-[0_-10px_30px_rgba(0,0,0,0.3)]">
          <NavItem 
            icon={<Home />} 
            label="Início" 
            isActive={currentView === 'home'} 
            onClick={() => setCurrentView('home')} 
          />
          <NavItem 
            icon={<List />} 
            label="Histórico" 
            isActive={currentView === 'history'} 
            onClick={() => setCurrentView('history')} 
          />
          <NavItem 
            icon={<BarChart3 />} 
            label="Relatórios" 
            isActive={currentView === 'reports'} 
            onClick={() => setCurrentView('reports')} 
          />
        </nav>
      </div>
    </div>
  );
}

// Componente de Ícone da Navegação Inferior
function NavItem({ icon, label, isActive, onClick }) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center gap-1 w-16 transition-colors duration-300 ${isActive ? 'text-[#ffc107]' : 'text-[#eaeaea]/40 hover:text-[#eaeaea]'}`}
    >
      <div className={`p-1.5 rounded-2xl transition-all duration-300 ${isActive ? 'bg-[#ffc107]/10 scale-110 shadow-[0_0_15px_rgba(255,193,7,0.15)]' : ''}`}>
        {React.cloneElement(icon, { className: 'w-6 h-6' })}
      </div>
      <span className="text-[10px] font-semibold tracking-wide">{label}</span>
    </button>
  );
}