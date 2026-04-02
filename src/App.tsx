import React, { useState, useEffect } from 'react';
import { Printer, Calculator, Save, User, FileText, Settings, Activity, Shield, Download, Upload, FilePlus, Cloud, CloudOff, LogIn, LogOut, Trash2 } from 'lucide-react';
import { addMonths, addYears, differenceInYears, parseISO, format } from 'date-fns';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import { auth, db } from './firebase';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, where, serverTimestamp, orderBy } from 'firebase/firestore';
import defaultLogo from './assets/logo.png';

// --- Tailwind UI Components ---
const Input = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input className={`flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 ${className}`} {...props} />
);

const Label = ({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={`text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 ${className}`} {...props} />
);

const Button = ({ className, variant = 'default', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'outline' | 'secondary' }) => {
  const variants = {
    default: 'bg-blue-600 text-white hover:bg-blue-700',
    outline: 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
    secondary: 'bg-gray-100 text-gray-900 hover:bg-gray-200',
  };
  return (
    <button className={`inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2 ${variants[variant]} ${className}`} {...props} />
  );
};

const Card = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`rounded-lg border border-gray-200 bg-white text-gray-950 shadow-sm ${className}`} {...props} />
);

const CardHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`flex flex-col space-y-1.5 p-6 ${className}`} {...props} />
);

const CardTitle = ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={`text-lg font-semibold leading-none tracking-tight ${className}`} {...props} />
);

const CardContent = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`p-6 pt-0 ${className}`} {...props} />
);

// --- Main Application ---
export default function App() {
  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form');
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [cloudCertificates, setCloudCertificates] = useState<any[]>([]);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [currentCloudId, setCurrentCloudId] = useState<string | null>(null);
  
  const [data, setData] = useState({
    // AME Settings
    country: 'REPUBLIC OF CYPRUS',
    department: 'DEPARTMENT OF CIVIL AVIATION',
    authority: 'HUNGARY',
    ameName: 'Dr George Athanasiou',
    ameId: 'CY-AME-03',
    ameCentre: 'Cyprus Aeromedical Centre CY-AeMC-02',
    ameEmail: 'medicals@cyprusaeromedicalcentre.com',
    
    // Patient Info
    certNumber: 'HU-00135245',
    firstName: 'Michael Magdy',
    lastName: 'MITRY',
    dob: '1999-11-01',
    nationality: 'Hungarian',
    
    // Exam Info
    dateOfIssue: new Date().toISOString().split('T')[0],
    limitations: 'None',
    operationalRemark: '',
    
    // Expiry Dates
    expClass1: '',
    expClass1Single: '',
    expClass2: '',
    expLapl: '',
    
    // Back Page Dates (Last)
    lastMedExam: new Date().toISOString().split('T')[0],
    lastEcg: new Date().toISOString().split('T')[0],
    lastAudio: '',
    lastOphth: '',
    lastOther: '',
    
    // Back Page Dates (Next)
    nextMedExam1: '',
    nextMedExam2: '',
    nextMedExamLapl: '',
    nextEcg1: '',
    nextEcg2: '',
    nextEcgLapl: '',
    nextAudio1: '',
    nextAudio2: '',
    nextAudioLapl: '',
    nextOphth1: '',
    nextOphth2: '',
    nextOphthLapl: '',
    nextOther1: '',
    nextOther2: '',
    nextOtherLapl: '',
    
    // Logo
    logoUrl: defaultLogo,
  });

  // Load draft or defaults on mount
  useEffect(() => {
    const draft = localStorage.getItem('certificateDraft');
    if (draft) {
      try {
        setData(JSON.parse(draft));
      } catch (e) {
        console.error('Failed to parse draft', e);
      }
    } else {
      const defaults = localStorage.getItem('ameDefaults');
      if (defaults) {
        setData(prev => ({ ...prev, ...JSON.parse(defaults) }));
      }
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Auto-save draft on data change
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      localStorage.setItem('certificateDraft', JSON.stringify(data));
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [data]);

  const handleSaveData = () => {
    const dataStr = JSON.stringify(data, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileName = data.lastName || data.firstName 
      ? `certificate_${data.lastName || ''}_${data.firstName || ''}`.replace(/[^a-z0-9_]/gi, '_').replace(/_+/g, '_').replace(/_$/, '')
      : 'certificate_draft';
    link.download = `${fileName}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLoadData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const loadedData = JSON.parse(event.target?.result as string);
        setData(prev => ({ ...prev, ...loadedData }));
        alert('Certificate data loaded successfully!');
      } catch (err) {
        alert('Failed to load data. Invalid file format.');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  const handleNewCertificate = () => {
    if (window.confirm('Are you sure you want to clear the current patient data and start a new certificate?')) {
      const defaults = localStorage.getItem('ameDefaults');
      const parsedDefaults = defaults ? JSON.parse(defaults) : {};
      
      setCurrentCloudId(null);
      setData({
        country: parsedDefaults.country || 'REPUBLIC OF CYPRUS',
        department: parsedDefaults.department || 'DEPARTMENT OF CIVIL AVIATION',
        authority: parsedDefaults.authority || 'HUNGARY',
        ameName: parsedDefaults.ameName || 'Dr George Athanasiou',
        ameId: parsedDefaults.ameId || 'CY-AME-03',
        ameCentre: parsedDefaults.ameCentre || 'Cyprus Aeromedical Centre CY-AeMC-02',
        ameEmail: parsedDefaults.ameEmail || 'medicals@cyprusaeromedicalcentre.com',
        logoUrl: defaultLogo,
        
        certNumber: '',
        firstName: '',
        lastName: '',
        dob: '',
        nationality: '',
        dateOfIssue: new Date().toISOString().split('T')[0],
        limitations: 'None',
        operationalRemark: '',
        expClass1: '',
        expClass1Single: '',
        expClass2: '',
        expLapl: '',
        lastMedExam: new Date().toISOString().split('T')[0],
        lastEcg: new Date().toISOString().split('T')[0],
        lastAudio: '',
        lastOphth: '',
        lastOther: '',
        nextMedExam1: '',
        nextMedExam2: '',
        nextMedExamLapl: '',
        nextEcg1: '',
        nextEcg2: '',
        nextEcgLapl: '',
        nextAudio1: '',
        nextAudio2: '',
        nextAudioLapl: '',
        nextOphth1: '',
        nextOphth2: '',
        nextOphthLapl: '',
        nextOther1: '',
        nextOther2: '',
        nextOtherLapl: '',
      });
    }
  };

  const handleSaveToCloud = async () => {
    if (!user) {
      alert('Please sign in to save to the cloud.');
      return;
    }
    
    setIsLoadingCloud(true);
    try {
      const certData = {
        ...data,
        uid: user.uid,
        updatedAt: Date.now(),
      };

      if (currentCloudId) {
        // Update existing
        await updateDoc(doc(db, 'certificates', currentCloudId), certData);
        alert('Certificate updated in the cloud successfully!');
      } else {
        // Create new
        certData.createdAt = Date.now();
        const docRef = await addDoc(collection(db, 'certificates'), certData);
        setCurrentCloudId(docRef.id);
        alert('Certificate saved to the cloud successfully!');
      }
    } catch (error: any) {
      console.error('Error saving to cloud:', error);
      alert('Failed to save to cloud: ' + error.message);
    } finally {
      setIsLoadingCloud(false);
    }
  };

  const fetchCloudCertificates = async () => {
    if (!user) return;
    setIsLoadingCloud(true);
    try {
      const q = query(collection(db, 'certificates'), where('uid', '==', user.uid));
      const querySnapshot = await getDocs(q);
      const certs: any[] = [];
      querySnapshot.forEach((doc) => {
        certs.push({ id: doc.id, ...doc.data() });
      });
      // Sort by updatedAt descending locally since we didn't create a composite index
      certs.sort((a, b) => b.updatedAt - a.updatedAt);
      setCloudCertificates(certs);
    } catch (error: any) {
      console.error('Error fetching certificates:', error);
      alert('Failed to fetch certificates: ' + error.message);
    } finally {
      setIsLoadingCloud(false);
    }
  };

  const handleOpenCloudModal = () => {
    setShowCloudModal(true);
    fetchCloudCertificates();
  };

  const handleLoadFromCloud = (cert: any) => {
    if (window.confirm('Loading this certificate will overwrite your current data. Continue?')) {
      const { id, uid, createdAt, updatedAt, ...certData } = cert;
      setData(prev => ({ ...prev, ...certData }));
      setCurrentCloudId(id);
      setShowCloudModal(false);
    }
  };

  const handleDeleteFromCloud = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this certificate from the cloud?')) {
      try {
        await deleteDoc(doc(db, 'certificates', id));
        setCloudCertificates(prev => prev.filter(c => c.id !== id));
        if (currentCloudId === id) {
          setCurrentCloudId(null);
        }
      } catch (error: any) {
        console.error('Error deleting certificate:', error);
        alert('Failed to delete certificate: ' + error.message);
      }
    }
  };

  const handleSignIn = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error('Error signing in:', error);
      alert('Failed to sign in: ' + error.message);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setCurrentCloudId(null);
    } catch (error: any) {
      console.error('Error signing out:', error);
    }
  };

  const handleChange = (field: string, value: string) => {
    setData(prev => ({ ...prev, [field]: value }));
  };

  const saveDefaults = () => {
    const defaults = {
      country: data.country,
      department: data.department,
      authority: data.authority,
      ameName: data.ameName,
      ameId: data.ameId,
      ameCentre: data.ameCentre,
      ameEmail: data.ameEmail,
      logoUrl: data.logoUrl,
    };
    localStorage.setItem('ameDefaults', JSON.stringify(defaults));
    alert('AME Settings saved as default!');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        handleChange('logoUrl', reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const calculateDates = () => {
    if (!data.dob || !data.dateOfIssue) {
      alert("Please enter Date of Birth and Date of Issue first.");
      return;
    }

    const birthDate = parseISO(data.dob);
    const examDate = parseISO(data.dateOfIssue);
    const age = differenceInYears(examDate, birthDate);

    const formatD = (date: Date) => format(date, 'yyyy-MM-dd');

    let c1, c1s, c2, lapl;

    // Class 1
    if (age < 40) {
      c1 = addMonths(examDate, 12);
      c1s = addMonths(examDate, 12);
    } else if (age >= 40 && age < 60) {
      c1 = addMonths(examDate, 12);
      c1s = addMonths(examDate, 6);
    } else {
      c1 = addMonths(examDate, 6);
      c1s = addMonths(examDate, 6);
    }

    // Class 2
    if (age < 40) {
      c2 = addMonths(examDate, 60);
    } else if (age >= 40 && age < 50) {
      c2 = addMonths(examDate, 24);
    } else {
      c2 = addMonths(examDate, 12);
    }

    // LAPL
    if (age < 40) {
      lapl = addMonths(examDate, 60);
    } else {
      lapl = addMonths(examDate, 24);
    }

    // ECG
    const ecgBase = data.lastEcg ? parseISO(data.lastEcg) : examDate;
    const ageAtEcg = differenceInYears(ecgBase, birthDate);
    let ecg1 = '', ecg2 = '';
    if (ageAtEcg < 30) {
      ecg1 = formatD(addMonths(ecgBase, 60));
    } else if (ageAtEcg >= 30 && ageAtEcg < 40) {
      ecg1 = formatD(addMonths(ecgBase, 24));
    } else if (ageAtEcg >= 40 && ageAtEcg < 50) {
      ecg1 = formatD(addMonths(ecgBase, 12));
    } else {
      ecg1 = formatD(c1); // same as Class 1 validity
    }
    if (ageAtEcg < 40) {
      ecg2 = formatD(addYears(birthDate, 40));
    } else if (ageAtEcg >= 50) {
      ecg2 = formatD(c2); // same as Class 2 validity
    }

    // Audiogram
    const audBase = data.lastAudio ? parseISO(data.lastAudio) : examDate;
    const ageAtAud = differenceInYears(audBase, birthDate);
    let aud1 = '', aud2 = '';
    if (ageAtAud < 40) {
      aud1 = formatD(addMonths(audBase, 60));
    } else {
      aud1 = formatD(addMonths(audBase, 24));
    }
    const hasIR = data.limitations && data.limitations.toUpperCase().includes('IR');
    if (hasIR) {
      if (ageAtAud < 40) {
        aud2 = formatD(addMonths(audBase, 60));
      } else {
        aud2 = formatD(addMonths(audBase, 24));
      }
    }

    // Ophthalmological
    const ophBase = data.lastOphth ? parseISO(data.lastOphth) : examDate;
    const ageAtOph = differenceInYears(ophBase, birthDate);
    let oph1 = '';
    if (ageAtOph < 40) {
      oph1 = formatD(addMonths(ophBase, 60));
    } else {
      oph1 = formatD(addMonths(ophBase, 24));
    }

    // Other (Lipids/OSA)
    const othBase = data.lastOther ? parseISO(data.lastOther) : examDate;
    const ageAtOth = differenceInYears(othBase, birthDate);
    let oth1 = '';
    if (ageAtOth < 40) {
      oth1 = formatD(addYears(birthDate, 40));
    } else if (ageAtOth >= 60) {
      oth1 = formatD(addMonths(othBase, 12));
    }

    setData(prev => ({
      ...prev,
      expClass1: formatD(c1),
      expClass1Single: formatD(c1s),
      expClass2: formatD(c2),
      expLapl: formatD(lapl),
      nextMedExam1: formatD(c1),
      nextMedExam2: formatD(c2),
      nextMedExamLapl: formatD(lapl),
      lastMedExam: data.dateOfIssue,
      lastEcg: data.lastEcg || data.dateOfIssue,
      nextEcg1: ecg1,
      nextEcg2: ecg2,
      lastAudio: data.lastAudio || data.dateOfIssue,
      nextAudio1: aud1,
      nextAudio2: aud2,
      lastOphth: data.lastOphth || data.dateOfIssue,
      nextOphth1: oph1,
      lastOther: data.lastOther || data.dateOfIssue,
      nextOther1: oth1,
    }));
  };

  const formatDatePrint = (dateString: string) => {
    if (!dateString) return '-';
    try {
      const [year, month, day] = dateString.split('-');
      return `${day}/${month}/${year}`;
    } catch {
      return dateString;
    }
  };

  const handleDownloadPDF = async () => {
    setIsGeneratingPDF(true);
    try {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      const page1 = document.getElementById('cert-page-1');

      if (page1) {
        // We use pixelRatio: 2 for better resolution
        const dataUrl1 = await toPng(page1, { pixelRatio: 2 });
        pdf.addImage(dataUrl1, 'PNG', 0, 0, 297, 210);

        pdf.save(`Medical_Certificate_${data.lastName || 'Unknown'}_${data.firstName || 'Unknown'}.pdf`);
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try printing to PDF instead.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      {/* Print Styles */}
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          @page { size: A4 landscape; margin: 0; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; background: white; }
          .no-print { display: none !important; }
          .print-only { display: block !important; }
          .print-page { width: 297mm; height: 210mm; overflow: hidden; box-sizing: border-box; background: white; }
        }
        .print-only { display: none; }
      `}} />

      {/* App Header (Hidden on Print) */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex flex-col xl:flex-row items-center justify-between gap-4 no-print sticky top-0 z-10">
        <div className="flex items-center gap-2 w-full xl:w-auto justify-between">
          <div className="flex items-center gap-3">
            <img src={defaultLogo} alt="Cyprus App Logo" className="h-8 w-8 object-contain" />
            <h1 className="text-xl font-bold text-gray-900 hidden lg:block">CYPRUS AEROMEDICAL EASA CERTIFICATE GENERATOR</h1>
            <h1 className="text-xl font-bold text-gray-900 lg:hidden">CYPRUS AEROMEDICAL</h1>
          </div>
          {/* Mobile Tab Toggle */}
          <div className="xl:hidden">
            <Button variant="secondary" onClick={() => setActiveTab(activeTab === 'form' ? 'preview' : 'form')} className="h-8 text-xs">
              {activeTab === 'form' ? 'Preview' : 'Edit'}
            </Button>
          </div>
        </div>
        
        <div className="flex items-center gap-2 w-full xl:w-auto overflow-x-auto pb-1 xl:pb-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="hidden xl:flex bg-gray-100 p-1 rounded-lg shrink-0">
            <button 
              onClick={() => setActiveTab('form')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'form' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
            >
              Data Entry
            </button>
            <button 
              onClick={() => setActiveTab('preview')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'preview' ? 'bg-white shadow-sm text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}
            >
              Preview & Print
            </button>
          </div>
          
          <div className="w-px h-6 bg-gray-300 mx-1 hidden xl:block shrink-0"></div>
          
          <Button variant="outline" onClick={handleNewCertificate} title="New Certificate" className="gap-2 shrink-0">
            <FilePlus className="h-4 w-4" /> <span className="hidden 2xl:inline">New</span>
          </Button>
          
          {/* Cloud Actions */}
          {user ? (
            <div className="flex items-center gap-2 shrink-0 bg-blue-50 p-1 rounded-lg border border-blue-100">
              <Button variant="outline" onClick={handleSaveToCloud} disabled={isLoadingCloud} title="Save to Cloud" className="gap-2 bg-white border-blue-200 text-blue-700 hover:bg-blue-100">
                <Cloud className="h-4 w-4" /> <span className="hidden 2xl:inline">Save Cloud</span>
              </Button>
              <Button variant="outline" onClick={handleOpenCloudModal} title="Load from Cloud" className="gap-2 bg-white border-blue-200 text-blue-700 hover:bg-blue-100">
                <CloudOff className="h-4 w-4" /> <span className="hidden 2xl:inline">My Certs</span>
              </Button>
              <Button variant="outline" onClick={handleSignOut} title="Sign Out" className="gap-2 bg-white border-blue-200 text-blue-700 hover:bg-blue-100 px-2">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button variant="outline" onClick={handleSignIn} title="Sign In to Save to Cloud" className="gap-2 shrink-0 bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100">
              <LogIn className="h-4 w-4" /> <span className="hidden 2xl:inline">Sign In</span>
            </Button>
          )}

          <div className="w-px h-6 bg-gray-300 mx-1 shrink-0"></div>

          <Button variant="outline" onClick={handleSaveData} title="Save Data to Local File" className="gap-2 shrink-0">
            <Save className="h-4 w-4" /> <span className="hidden 2xl:inline">Save File</span>
          </Button>
          <div className="relative flex items-center shrink-0" title="Load Data from Local File">
            <input type="file" accept=".json" onChange={handleLoadData} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
            <Button variant="outline" className="gap-2 pointer-events-none">
              <Upload className="h-4 w-4" /> <span className="hidden 2xl:inline">Load File</span>
            </Button>
          </div>
          
          <div className="w-px h-6 bg-gray-300 mx-1 shrink-0"></div>
          
          <Button variant="outline" onClick={handleDownloadPDF} disabled={isGeneratingPDF} className="gap-2 shrink-0">
            <Download className="h-4 w-4" /> <span className="hidden 2xl:inline">{isGeneratingPDF ? 'Generating...' : 'PDF'}</span>
          </Button>
          <Button onClick={() => window.print()} className="gap-2 shrink-0">
            <Printer className="h-4 w-4" /> <span className="hidden 2xl:inline">Print</span>
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="p-6 max-w-7xl mx-auto no-print">
        {activeTab === 'form' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Patient Info Card */}
              <Card>
                <CardHeader className="border-b border-gray-100 bg-gray-50/50 pb-4">
                  <CardTitle className="flex items-center gap-2 text-blue-800">
                    <User className="h-5 w-5" /> Patient Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>First Name</Label>
                    <Input value={data.firstName} onChange={e => handleChange('firstName', e.target.value)} placeholder="e.g. John" />
                  </div>
                  <div className="space-y-2">
                    <Label>Last Name</Label>
                    <Input value={data.lastName} onChange={e => handleChange('lastName', e.target.value)} placeholder="e.g. DOE" />
                  </div>
                  <div className="space-y-2">
                    <Label>Date of Birth</Label>
                    <Input type="date" value={data.dob} onChange={e => handleChange('dob', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Nationality</Label>
                    <Input value={data.nationality} onChange={e => handleChange('nationality', e.target.value)} placeholder="e.g. Hungarian" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Certificate Number</Label>
                    <Input value={data.certNumber} onChange={e => handleChange('certNumber', e.target.value)} placeholder="e.g. HU-00135245" />
                  </div>
                </CardContent>
              </Card>

              {/* Examination & Expiries Card */}
              <Card>
                <CardHeader className="border-b border-gray-100 bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-blue-800">
                    <Activity className="h-5 w-5" /> Examination & Expiries
                  </CardTitle>
                  <Button variant="outline" size="sm" onClick={calculateDates} className="h-8 gap-1 text-xs">
                    <Calculator className="h-3 w-3" /> Auto-Calculate
                  </Button>
                </CardHeader>
                <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2 md:col-span-2">
                    <Label>Date of Issue</Label>
                    <Input type="date" value={data.dateOfIssue} onChange={e => handleChange('dateOfIssue', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Class 1 Expiry</Label>
                    <Input type="date" value={data.expClass1} onChange={e => handleChange('expClass1', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Class 1 Single-Pilot Expiry</Label>
                    <Input type="date" value={data.expClass1Single} onChange={e => handleChange('expClass1Single', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Class 2 Expiry</Label>
                    <Input type="date" value={data.expClass2} onChange={e => handleChange('expClass2', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>LAPL Expiry</Label>
                    <Input type="date" value={data.expLapl} onChange={e => handleChange('expLapl', e.target.value)} />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Limitations (Code)</Label>
                    <Input value={data.limitations} onChange={e => handleChange('limitations', e.target.value)} placeholder="e.g. VDL, None" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Operational Remark</Label>
                    <Input value={data.operationalRemark} onChange={e => handleChange('operationalRemark', e.target.value)} placeholder="Any remarks..." />
                  </div>
                </CardContent>
              </Card>

              {/* Back Page Dates Card */}
              <Card className="lg:col-span-2">
                <CardHeader className="border-b border-gray-100 bg-gray-50/50 pb-4">
                  <CardTitle className="flex items-center gap-2 text-blue-800">
                    <FileText className="h-5 w-5" /> Additional Tests (Back Page)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6 overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                      <tr>
                        <th className="px-4 py-3">Test</th>
                        <th className="px-4 py-3">Date Last</th>
                        <th className="px-4 py-3">Next Class 1</th>
                        <th className="px-4 py-3">Next Class 2</th>
                        <th className="px-4 py-3">Next LAPL</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="px-4 py-2 font-medium">Medical Exam</td>
                        <td className="px-2 py-2"><Input type="date" value={data.lastMedExam} onChange={e => handleChange('lastMedExam', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextMedExam1} onChange={e => handleChange('nextMedExam1', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextMedExam2} onChange={e => handleChange('nextMedExam2', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextMedExamLapl} onChange={e => handleChange('nextMedExamLapl', e.target.value)} className="h-8" /></td>
                      </tr>
                      <tr className="border-b">
                        <td className="px-4 py-2 font-medium">ECG</td>
                        <td className="px-2 py-2"><Input type="date" value={data.lastEcg} onChange={e => handleChange('lastEcg', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextEcg1} onChange={e => handleChange('nextEcg1', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextEcg2} onChange={e => handleChange('nextEcg2', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextEcgLapl} onChange={e => handleChange('nextEcgLapl', e.target.value)} className="h-8" /></td>
                      </tr>
                      <tr className="border-b">
                        <td className="px-4 py-2 font-medium">Audiogram</td>
                        <td className="px-2 py-2"><Input type="date" value={data.lastAudio} onChange={e => handleChange('lastAudio', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextAudio1} onChange={e => handleChange('nextAudio1', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextAudio2} onChange={e => handleChange('nextAudio2', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextAudioLapl} onChange={e => handleChange('nextAudioLapl', e.target.value)} className="h-8" /></td>
                      </tr>
                      <tr className="border-b">
                        <td className="px-4 py-2 font-medium">Ophthalmological</td>
                        <td className="px-2 py-2"><Input type="date" value={data.lastOphth} onChange={e => handleChange('lastOphth', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOphth1} onChange={e => handleChange('nextOphth1', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOphth2} onChange={e => handleChange('nextOphth2', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOphthLapl} onChange={e => handleChange('nextOphthLapl', e.target.value)} className="h-8" /></td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2 font-medium">Other (Lipids/OSA)</td>
                        <td className="px-2 py-2"><Input type="date" value={data.lastOther} onChange={e => handleChange('lastOther', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOther1} onChange={e => handleChange('nextOther1', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOther2} onChange={e => handleChange('nextOther2', e.target.value)} className="h-8" /></td>
                        <td className="px-2 py-2"><Input type="date" value={data.nextOtherLapl} onChange={e => handleChange('nextOtherLapl', e.target.value)} className="h-8" /></td>
                      </tr>
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {/* AME Settings Card */}
              <Card className="lg:col-span-2">
                <CardHeader className="border-b border-gray-100 bg-gray-50/50 pb-4 flex flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-blue-800">
                    <Settings className="h-5 w-5" /> AME & Authority Settings
                  </CardTitle>
                  <Button variant="outline" size="sm" onClick={saveDefaults} className="h-8 gap-1 text-xs">
                    <Save className="h-3 w-3" /> Save as Default
                  </Button>
                </CardHeader>
                <CardContent className="pt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label>Country</Label>
                    <Input value={data.country} onChange={e => handleChange('country', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Department</Label>
                    <Input value={data.department} onChange={e => handleChange('department', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Authority</Label>
                    <Input value={data.authority} onChange={e => handleChange('authority', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>AME Name</Label>
                    <Input value={data.ameName} onChange={e => handleChange('ameName', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>AME ID</Label>
                    <Input value={data.ameId} onChange={e => handleChange('ameId', e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>AME Centre</Label>
                    <Input value={data.ameCentre} onChange={e => handleChange('ameCentre', e.target.value)} />
                  </div>
                  <div className="space-y-2 md:col-span-3">
                    <Label>AME Email</Label>
                    <Input value={data.ameEmail} onChange={e => handleChange('ameEmail', e.target.value)} />
                  </div>
                  <div className="space-y-2 md:col-span-3">
                    <Label>Logo</Label>
                    <img src={defaultLogo} alt="Cyprus Logo" className="h-16 object-contain mt-2 p-1" />
                  </div>
                </CardContent>
              </Card>

            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="flex flex-col items-center gap-8 py-8 bg-gray-200 rounded-xl border border-gray-300 shadow-inner overflow-x-auto">
            <div className="text-sm text-gray-500 mb-2 font-medium flex items-center gap-2">
              <Printer className="h-4 w-4" />
              For best results, print on A4 Landscape with Margins set to "None".
            </div>
            {/* The Print Layout is rendered here for preview, but also used for actual printing */}
            <div className="print-only" style={{ display: 'block' }}>
              <CertificatePrintLayout data={data} formatDatePrint={formatDatePrint} />
            </div>
          </div>
        )}
      </main>

      {/* Actual Print Layout (Hidden on screen unless in preview, visible on print) */}
      <div className={activeTab === 'preview' ? 'hidden print:block' : 'print-only'}>
        <CertificatePrintLayout data={data} formatDatePrint={formatDatePrint} />
      </div>

      {/* Hidden container specifically for PDF generation to ensure dimensions are perfect */}
      <div id="pdf-container" className="absolute top-[20000px] left-[20000px] bg-white w-[297mm] no-print">
        <CertificatePrintLayout data={data} formatDatePrint={formatDatePrint} isPdf={true} />
      </div>

      {/* Cloud Certificates Modal */}
      {showCloudModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 no-print">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[80vh] flex flex-col">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Cloud className="h-5 w-5 text-blue-600" /> My Cloud Certificates
              </h2>
              <button onClick={() => setShowCloudModal(false)} className="text-gray-500 hover:text-gray-700">
                ✕
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              {isLoadingCloud ? (
                <div className="text-center py-8 text-gray-500">Loading certificates...</div>
              ) : cloudCertificates.length === 0 ? (
                <div className="text-center py-8 text-gray-500">No certificates saved to the cloud yet.</div>
              ) : (
                <div className="space-y-3">
                  {cloudCertificates.map((cert) => (
                    <div key={cert.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:border-blue-300 hover:bg-blue-50/50 transition-colors">
                      <div>
                        <div className="font-semibold text-gray-900">
                          {cert.lastName}, {cert.firstName}
                        </div>
                        <div className="text-sm text-gray-500 flex gap-4 mt-1">
                          <span>Cert: {cert.certNumber || 'N/A'}</span>
                          <span>DOB: {cert.dob || 'N/A'}</span>
                          <span>Saved: {new Date(cert.updatedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleLoadFromCloud(cert)}>
                          Load
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDeleteFromCloud(cert.id)} className="text-red-600 hover:bg-red-50 hover:border-red-200">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-6 border-t border-gray-100 bg-gray-50 rounded-b-xl flex justify-end">
              <Button variant="outline" onClick={() => setShowCloudModal(false)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Print Layout Component ---
function CertificatePrintLayout({ data, formatDatePrint, isPdf = false }: { data: any, formatDatePrint: (d: string) => string, isPdf?: boolean }) {
  return (
    <div id={isPdf ? 'cert-page-1' : undefined} className="print-page flex flex-col border-2 border-black bg-white text-black font-sans mx-auto shadow-xl print:shadow-none print:mx-0 w-[297mm] h-[210mm] box-border">
      
      {/* Top Row - 50% height */}
      <div className="flex flex-row h-1/2 border-b-2 border-black">
        {/* Column 1 */}
        <div className="w-1/4 border-r-2 border-black p-4 flex flex-col items-center text-center">
          <div className="mt-4 mb-2">
            <img src={defaultLogo} alt="Logo" className="h-16 w-16 object-contain" />
          </div>
          <div className="font-bold text-sm mt-4 tracking-wide">EUROPEAN UNION</div>
          <div className="font-bold text-sm mt-2 tracking-wide">{data.country}</div>
          <div className="font-bold text-sm mt-2 tracking-wide">{data.department}</div>
          
          <div className="font-bold text-lg mt-10 tracking-widest">MEDICAL CERTIFICATE</div>
          <div className="text-sm mt-4">Pertaining to a Part-FCL Licence</div>
          
          <div className="text-[10px] mt-auto mb-4 px-2 leading-tight">
            Issued in accordance with Part-MED<br/>
            This medical certificate complies with ICAO standards, except the LAPL certificate.
          </div>
        </div>

        {/* Column 2 */}
        <div className="w-1/4 border-r-2 border-black flex flex-col">
          <div className="border-b-2 border-black p-3 h-1/6 flex flex-col justify-center">
            <div className="text-xs">I. Authority that issued or is to issue the pilot licence:</div>
            <div className="font-bold mt-1 text-sm">{data.authority}</div>
          </div>
          <div className="border-b-2 border-black p-3 h-1/6 flex flex-col justify-center">
            <div className="text-xs">III. Certificate Number: <span className="font-bold text-sm ml-1">{data.certNumber}</span></div>
          </div>
          <div className="border-b-2 border-black p-3 h-1/6 flex flex-col justify-center">
            <div className="text-xs">IV. Last and First Name of Holder</div>
            <div className="font-bold mt-1 text-sm uppercase">{data.lastName}, {data.firstName}</div>
          </div>
          <div className="border-b-2 border-black p-3 h-1/6 flex flex-col justify-center">
            <div className="text-[11px] whitespace-nowrap">XIV. Date of Birth (dd/mm/yyyy): <span className="font-bold text-sm ml-1">{formatDatePrint(data.dob)}</span></div>
          </div>
          <div className="border-b-2 border-black p-3 h-1/6 flex flex-col justify-center">
            <div className="text-xs">XI. Nationality(ies): <span className="font-bold text-sm ml-1">{data.nationality}</span></div>
          </div>
          <div className="p-3 h-1/6 flex flex-col">
            <div className="text-xs">Signature of holder:</div>
          </div>
        </div>

        {/* Column 3 */}
        <div className="w-1/4 border-r-2 border-black flex flex-col text-sm overflow-hidden">
          <div className="flex flex-row border-b-2 border-black flex-[6] min-h-0">
            <div className="w-[35%] p-2 text-xs border-r-2 border-black flex items-center">
              IX Expiry date of this certificate
            </div>
            <div className="w-[65%] flex flex-col">
              <div className="flex flex-row border-b-2 border-black flex-1 min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1 flex items-center text-xs">Class 1</div>
                <div className="w-[40%] p-1 flex items-center justify-center font-bold text-xs">{formatDatePrint(data.expClass1)}</div>
              </div>
              <div className="flex flex-row border-b-2 border-black flex-[1.5] min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1 flex items-center text-[9px] leading-tight">Class 1 single-pilot commercial operations carrying passengers</div>
                <div className="w-[40%] p-1 flex items-center justify-center font-bold text-xs">{formatDatePrint(data.expClass1Single)}</div>
              </div>
              <div className="flex flex-row border-b-2 border-black flex-1 min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1 flex items-center text-xs">Class 2</div>
                <div className="w-[40%] p-1 flex items-center justify-center font-bold text-xs">{formatDatePrint(data.expClass2)}</div>
              </div>
              <div className="flex flex-row border-b-2 border-black flex-1 min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1"></div>
                <div className="w-[40%] p-1"></div>
              </div>
              <div className="flex flex-row border-b-2 border-black flex-1 min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1 flex items-center text-xs">LAPL</div>
                <div className="w-[40%] p-1 flex items-center justify-center font-bold text-xs">{formatDatePrint(data.expLapl)}</div>
              </div>
              <div className="flex flex-row flex-1 min-h-0">
                <div className="w-[60%] border-r-2 border-black p-1"></div>
                <div className="w-[40%] p-1"></div>
              </div>
            </div>
          </div>
          <div className="flex flex-row border-b-2 border-black flex-[1] min-h-0">
            <div className="w-[74%] border-r-2 border-black p-2 flex items-center justify-end text-xs">
              X. Date of issue
            </div>
            <div className="w-[26%] p-2 flex items-center justify-center font-bold text-xs">
              {formatDatePrint(data.dateOfIssue)}
            </div>
          </div>
          <div className="p-2 flex flex-col flex-[4] min-h-0">
            <div className="text-[10px] leading-tight">XI. Name and signature of AME/Medical Assessor/GMP:</div>
            <div className="text-[9px] mt-1 leading-tight">{data.ameName} {data.ameId} {data.ameCentre}</div>
            <div className="text-[9px] text-blue-600 underline mt-1 text-right">{data.ameEmail}</div>
            <div className="text-[10px] font-bold mt-2">Seal or Stamp</div>
          </div>
        </div>

        {/* Column 4 */}
        <div className="w-1/4 p-3 flex flex-col">
          <div className="text-sm">XIII. Limitations:</div>
          <div className="font-bold mt-2">Code: {data.limitations || 'None'}</div>
          
          <div className="border-t-2 border-black mt-12 pt-2">
            <div className="text-sm">Operational remark:</div>
            <div className="text-sm mt-2">{data.operationalRemark}</div>
          </div>
          
          <div className="mt-auto text-[10px] mb-2">EAMR: {data.certNumber}</div>
        </div>
      </div>

      {/* Bottom Row - 50% height */}
      <div className="flex flex-row h-1/2">
        {/* Bottom Column 1 - Left Half (Rotated) */}
        <div className="w-1/2 border-r-2 border-black relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 w-[96mm] h-[136mm] flex flex-col justify-between p-2">
            
            {/* Date Last Table */}
            <div>
              <table className="w-full border-collapse border border-black text-[7.5px] text-center">
                <thead>
                  <tr>
                    <th className="border border-black p-1 w-[25%] font-normal" rowSpan={2}>Date</th>
                    <th className="border border-black p-1 w-[15%] font-normal" rowSpan={2}>Last</th>
                    <th className="border border-black p-1 w-[60%] font-normal" colSpan={3}>Next</th>
                  </tr>
                  <tr>
                    <th className="border border-black p-1 w-[20%] font-normal">Class 1</th>
                    <th className="border border-black p-1 w-[20%] font-normal">Class 2</th>
                    <th className="border border-black p-1 w-[20%] font-normal">LAPL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-black p-1 text-center font-normal h-[16%]">
                      Medical Examination
                    </td>
                    <td className="border border-black p-1">{formatDatePrint(data.lastMedExam)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextMedExam1)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextMedExam2)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextMedExamLapl)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 text-center font-normal h-[16%]">
                      ECG
                    </td>
                    <td className="border border-black p-1">{formatDatePrint(data.lastEcg)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextEcg1)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextEcg2)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextEcgLapl)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 text-center font-normal h-[16%] leading-tight">
                      Audiogram<br/><span className="text-[6px]">(For class 1, and for class<br/>2 with IR or en route IR)</span>
                    </td>
                    <td className="border border-black p-1">{formatDatePrint(data.lastAudio)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextAudio1)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextAudio2)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextAudioLapl)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 text-center font-normal h-[16%] leading-tight">
                      Ophthalmological<br/>examination
                    </td>
                    <td className="border border-black p-1">{formatDatePrint(data.lastOphth)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextOphth1)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextOphth2)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextOphthLapl)}</td>
                  </tr>
                  <tr>
                    <td className="border border-black p-1 text-center font-normal h-[16%] leading-tight">
                      Other Information<br/>Lipids/OSA
                    </td>
                    <td className="border border-black p-1">{formatDatePrint(data.lastOther)}</td>
                    <td className="border border-black p-1 font-bold">{formatDatePrint(data.nextOther1)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextOther2)}</td>
                    <td className="border border-black p-1">{formatDatePrint(data.nextOtherLapl)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* MED.A.020 Text */}
            <div className="text-[5.5px] leading-tight text-left mt-2">
              <div className="font-bold mb-0.5">MED.A.020 Decrease in medical fitness</div>
              <div>(a) License holders shall not exercise the privileges of their license and related ratings or certificates, and student pilots shall not fly solo, at any time when they:</div>
              <div className="pl-4 flex"><span className="mr-1">(1)</span><span>are aware of any decrease in their medical fitness that might render them unable to safely exercise those privileges;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(2)</span><span>take or use any prescribed or non-prescribed medication that is likely to interfere with the safe exercise of the privileges of the applicable license;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(3)</span><span>receive any medical, surgical or other treatment that is likely to interfere with the safe exercise of the privileges of the applicable licence.</span></div>
              <div>(b) In addition, license holders shall, without undue delay, and before exercising the privileges of their licence, seek aero-medical advice from the AeMC, AME or GMP, as applicable, when they:</div>
              <div className="pl-4 flex"><span className="mr-1">(1)</span><span>have undergone a surgical operation or invasive procedure;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(2)</span><span>have commenced the regular use of any medication;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(3)</span><span>have suffered any significant personal injury involving incapacity to function as a member of the flight crew;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(4)</span><span>have been suffering from any significant illness involving incapacity to function as a member of the flight crew;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(5)</span><span>are pregnant;</span></div>
              <div className="pl-4 flex"><span className="mr-1">(6)</span><span>have been admitted to hospital or medical clinic; or</span></div>
              <div className="pl-4 flex"><span className="mr-1">(7)</span><span>first require correcting lenses.</span></div>
            </div>

          </div>
        </div>

        {/* Bottom Column 2 - Right Half (Rotated) */}
        <div className="w-1/2 relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 w-[102mm] h-[146mm] flex flex-col justify-center p-2">
            
            <div className="text-[7px] font-bold mb-1 text-center">Medical Certificates<br/>Minimum Periodic requirements</div>
            <table className="w-full h-full border-collapse border border-black text-[5.5px] leading-tight">
              <thead>
                <tr>
                  <th className="border border-black p-0.5 text-center font-bold">Licence</th>
                  <th className="border border-black p-0.5 text-center font-bold">Class 1-CPL ATPL</th>
                  <th className="border border-black p-0.5 text-center font-bold">CLASS 2-PPL</th>
                  <th className="border border-black p-0.5 text-center font-bold">LAPL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Initial<br/>Examination</td>
                  <td className="border border-black p-0.5 text-center">AeMC</td>
                  <td className="border border-black p-0.5 text-center">AeMC or AME</td>
                  <td className="border border-black p-0.5 text-center">AeMC or AME</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Max medical<br/>Certificate<br/>validity</td>
                  <td className="border border-black p-0.5 text-center">&lt;40: 12 months<br/>40-59*: 6 months<br/>40-59: 12 months<br/>&gt;60: 6 months</td>
                  <td className="border border-black p-0.5 text-center">&lt;40: 5 years<br/>40-49: 2 years<br/>&gt;50: 12 months</td>
                  <td className="border border-black p-0.5 text-center">&lt;40 years: 5<br/>years<br/>&gt;40: 2 years</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Haemoglobin</td>
                  <td className="border border-black p-0.5 text-center">Every Examination</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">X-ray</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Electrocardiogr<br/>aphy</td>
                  <td className="border border-black p-0.5 text-center">Initial, then &lt;30: 5-yearly;<br/>30-39: 2-yearly; 40-49: annually; &gt;50:<br/>every examination</td>
                  <td className="border border-black p-0.5 text-center">Initial, then at the first<br/>exam after age 40;<br/>&gt;50: every examination</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Audiogram</td>
                  <td className="border border-black p-0.5 text-center">Initial<br/>&lt;40: 60 months<br/>&gt;40: 24 months</td>
                  <td className="border border-black p-0.5 text-center">Instrument Rating only<br/>(Initial, &lt;40: 60 months,<br/>&gt;40: 24 months)</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Extended ENT</td>
                  <td className="border border-black p-0.5 text-center">Initial; (Single-HEMS at age 60)</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Extended<br/>Ophthalmology</td>
                  <td className="border border-black p-0.5 text-center">Initial, then according to Part-Med;<br/>refractive error between -3.0 and -6.0 or +3-<br/>+5.0 dioptres, or astigmatism or<br/>anisometropia between 2.0 and 3.0 dioptres:<br/>5-yearly<br/>refractive error &gt;-6.0 or +5.0 dioptres, or<br/>astigmatism or anisometropia &gt;3.0 dioptres: 2-<br/>yearly<br/>(Single-HEMS &gt;60: annually, including<br/>Ishihara)</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Extended<br/>Cardiovascular<br/>assessment</td>
                  <td className="border border-black p-0.5 text-center">&gt;65: 4-yearly<br/>(Single-HEMS: at age 60)</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Cardiovascular<br/>risk factor<br/>assessment</td>
                  <td className="border border-black p-0.5 text-center">&gt;40</td>
                  <td className="border border-black p-0.5 text-center">&gt;40</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Lipid Profile</td>
                  <td className="border border-black p-0.5 text-center">Initial, then at 40; then if indicated<br/>&gt;60 annually</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Pulmonary<br/>functional tests</td>
                  <td className="border border-black p-0.5 text-center">Initial, then if indicated<br/>(Single-HEMS: &gt;60)</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Urinalysis</td>
                  <td className="border border-black p-0.5 text-center">Every examination</td>
                  <td className="border border-black p-0.5 text-center">Every examination</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Mental health<br/>assessment</td>
                  <td className="border border-black p-0.5 text-center">Every examination</td>
                  <td className="border border-black p-0.5 text-center">Every examination</td>
                  <td className="border border-black p-0.5 text-center">Every examination</td>
                </tr>
                <tr>
                  <td className="border border-black p-0.5 text-center font-bold">Alcohol and<br/>drug screening</td>
                  <td className="border border-black p-0.5 text-center">Initial, then if indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                  <td className="border border-black p-0.5 text-center">If indicated</td>
                </tr>
              </tbody>
            </table>
            <div className="text-[5.5px] mt-1 text-left leading-tight">
              <strong>Remark:</strong> Any test may be required at any time if clinically indicated<br/>
              The periodicity of the examination agrees with the EASA regulations. Sub examinations maybe anticipated in
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
