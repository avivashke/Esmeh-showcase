import { useState } from 'react'
import { Download, Share, Smartphone, X } from 'lucide-react'
import { usePwaInstall } from '../lib/pwa'
import { useI18n } from '../lib/i18n'

export default function InstallBanner() {
  const { t } = useI18n()
  const { canPromptInstall, isInstalled, isIos, promptInstall } = usePwaInstall()
  const [dismissed, setDismissed] = useState(false)

  if (isInstalled || dismissed) return null

  return (
    <div className="install-banner">
      <div className="install-banner-top">
        <div className="install-banner-title">
          <Smartphone size={18} />
          <span>{t('התקנה כאפליקציה במכשיר')}</span>
        </div>
        <button className="icon-btn ghost" onClick={() => setDismissed(true)} aria-label={t('סגור')}>
          <X size={16} />
        </button>
      </div>

      {canPromptInstall ? (
        <div className="install-banner-body">
          <p>{t('התקן את Esmeh על מסך הבית לגישה מהירה ומסך מלא (מומלץ לטאבלט ולסמסונג).')}</p>
          <button className="btn btn-accent full" onClick={() => void promptInstall()}>
            <Download size={16} />
            <span>{t('התקן אפליקציה בלחיצה')}</span>
          </button>
        </div>
      ) : isIos ? (
        <div className="install-banner-body">
          <p>
            {t('באייפון (Safari): לחץ על כפתור השיתוף')}{' '}
            <span className="inline-chip">
              <Share size={13} /> {t('שיתוף')}
            </span>{' '}
            {t('למטה ← בחר')} <strong>{t('״הוסף למסך הבית״')}</strong>.
          </p>
        </div>
      ) : (
        <div className="install-banner-body">
          <p>
            {t('ב-Chrome (טאבלט / סמסונג): לחץ על תפריט')} <strong>⋮</strong> {t('למעלה ← בחר')}{' '}
            <strong>{t('״התקן אפליקציה״')}</strong> {t('או')} <strong>{t('״הוסף למסך הבית״')}</strong>.
          </p>
        </div>
      )}
    </div>
  )
}
