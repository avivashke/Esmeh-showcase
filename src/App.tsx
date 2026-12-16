import { useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Home from './pages/Home'
import Start from './pages/Start'
import Device from './pages/Device'
import Viewer from './pages/Viewer'
import BrainViewer from './pages/BrainViewer'
import BrainTablet from './pages/BrainTablet'
import BrainDashboard from './pages/BrainDashboard'
import Login from './pages/Login'
import AccessibilityWidget from './components/AccessibilityWidget'
import { EsmehLegalDoc, LegalComplianceModal, PrivacyConsentBanner } from './components/LegalCompliance'
import { LangProvider, LanguageSwitcher, useI18n } from './lib/i18n'

export default function App() {
  return (
    <LangProvider>
      <AppInner />
    </LangProvider>
  )
}

function AppInner() {
  const { t } = useI18n()
  const [legalDoc, setLegalDoc] = useState<EsmehLegalDoc>(null)
  const [a11yOpen, setA11yOpen] = useState(false)

  return (
    <>
      <a href="#main-content" className="skip-link">
        {t('דלג לתוכן הראשי')}
      </a>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/start" element={<Start />} />
        <Route path="/brain-viewer" element={<BrainViewer />} />
        <Route path="/brain-tablet" element={<BrainTablet />} />
        <Route path="/brain-pc" element={<BrainDashboard />} />
        <Route path="/device" element={<Device />} />
        <Route path="/viewer" element={<Viewer />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <footer className="legal-footer" aria-label={t('קישורים משפטיים ונגישות')}>
        <p className="muted small">
          {t('ניטור חיות מחמד בבית פרטי בלבד (חוק האזנת סתר תשל״ט-1979 וחוק הגנת הפרטיות תיקון 13)')}
        </p>
        <nav aria-label={t('ניווט משפטי ונגישות')} className="legal-footer-links">
          <button type="button" className="inline-link-btn" onClick={() => setA11yOpen(true)}>
            {t('תפריט נגישות')}
          </button>
          <button type="button" className="inline-link-btn" onClick={() => setLegalDoc('accessibility')}>
            {t('הצהרת נגישות (ת״י 5568)')}
          </button>
          <button type="button" className="inline-link-btn" onClick={() => setLegalDoc('privacy')}>
            {t('מדיניות פרטיות (תיקון 13)')}
          </button>
          <button type="button" className="inline-link-btn" onClick={() => setLegalDoc('terms')}>
            {t('תנאי שימוש וגילוי ניטור')}
          </button>
        </nav>
      </footer>

      <LanguageSwitcher />

      <AccessibilityWidget
        externalOpen={a11yOpen}
        onExternalClose={() => setA11yOpen(false)}
        onOpenStatement={() => setLegalDoc('accessibility')}
      />
      <PrivacyConsentBanner onOpenPrivacy={() => setLegalDoc('privacy')} />
      <LegalComplianceModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  )
}
