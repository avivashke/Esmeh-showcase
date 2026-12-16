/**
 * Translation dictionary for the whole UI.
 * Keys are the Hebrew UI strings. `makeT(lang)` returns the text in the
 * selected language, or the Hebrew text when there is no translation.
 */
import { EN_EXTRA, ES_EXTRA } from './i18nExtra'

export type Lang = 'he' | 'es' | 'en'

export const LANG_STORAGE_KEY = 'esmeh-lang-v1'

export const ES: Record<string, string> = {
  // Common
  ראשי: 'Inicio',
  'מסך ראשי': 'Pantalla principal',
  מפה: 'Mapa',
  סגור: 'Cerrar',
  'סגור סרטון': 'Cerrar vídeo',
  'תמונה מוגדלת': 'Imagen ampliada',
  מחובר: 'Conectado',
  ממתין: 'En espera',
  'לא מחובר': 'No conectada',
  'טוען…': 'Cargando…',
  'בודק…': 'Comprobando…',
  'הועתק!': '¡Copiado!',
  טלפון: 'Teléfono',
  טאבלט: 'Tablet',
  שניות: 'segundos',
  'הפעל טאבלט': 'Iniciar tablet',
  'הפעל טאבלט (מצלמה + פלאש + רמקול)': 'Iniciar tablet (cámara + flash + altavoz)',

  // App footer
  'דלג לתוכן הראשי': 'Ir al contenido principal',
  'קישורים משפטיים ונגישות': 'Enlaces legales y accesibilidad',
  'ניטור חיות מחמד בבית פרטי בלבד (חוק האזנת סתר תשל״ט-1979 וחוק הגנת הפרטיות תיקון 13)':
    'Monitoreo de mascotas solo en el hogar privado (Ley de escuchas 1979 y Ley de privacidad, enmienda 13)',
  'ניווט משפטי ונגישות': 'Navegación legal y accesibilidad',
  'תפריט נגישות': 'Menú de accesibilidad',
  'הצהרת נגישות (ת״י 5568)': 'Declaración de accesibilidad (SI 5568)',
  'מדיניות פרטיות (תיקון 13)': 'Política de privacidad (enmienda 13)',
  'תנאי שימוש וגילוי ניטור': 'Condiciones de uso y aviso de monitoreo',

  // Install banner
  'התקנה כאפליקציה במכשיר': 'Instalar como aplicación',
  'התקן את Esmeh על מסך הבית לגישה מהירה ומסך מלא (מומלץ לטאבלט ולסמסונג).':
    'Instala Esmeh en la pantalla de inicio para acceso rápido y pantalla completa (recomendado para tablet y Samsung).',
  'התקן אפליקציה בלחיצה': 'Instalar aplicación con un toque',
  'באייפון (Safari): לחץ על כפתור השיתוף': 'En iPhone (Safari): pulsa el botón Compartir',
  שיתוף: 'Compartir',
  'למטה ← בחר': 'abajo ← elige',
  '״הוסף למסך הבית״': '«Añadir a pantalla de inicio»',
  'ב-Chrome (טאבלט / סמסונג): לחץ על תפריט': 'En Chrome (tablet / Samsung): pulsa el menú',
  'למעלה ← בחר': 'arriba ← elige',
  '״התקן אפליקציה״': '«Instalar aplicación»',
  'או': 'o',

  // Phone viewer header
  'בויקה ואסמה — ניטור חי': 'Boyka y Esmeh — monitoreo en vivo',
  'מחובר למוח באסוס': 'Conectado al cerebro en el Asus',
  'מתחבר…': 'Conectando…',
  'החלף שם משתמש (אביב / יולי)': 'Cambiar usuario (Aviv / Yuli)',

  // Status banner
  'בויקה / אסמה': 'Boyka / Esmeh',
  'באזור הספות! משמיע הקלטות בטאבלט…': '¡en la zona de los sofás! Reproduciendo grabaciones en el tablet…',
  'לא על הספות — הגנה פעילה': 'no está en los sofás — protección activa',
  'הגנת הספות האוטומטית כבויה כרגע': 'La protección automática de los sofás está apagada',
  'מדבר/ת עכשיו בטאבלט': 'está hablando ahora en el tablet',
  'פלאש הטאבלט דולק כרגע להארת הספות': '🔦 El flash del tablet está encendido para iluminar los sofás',
  'זוהה אדם בחדר — ההשמעה האוטומטית מושהית': 'Hay una persona en la habitación — el audio automático está en pausa',
  'רמקול טאבלט מחובר': 'Altavoz del tablet conectado',
  'הטאבלט לא מחובר כרגע — פתח מצב טאבלט': '⚠️ El tablet no está conectado — abre el modo tablet',
  'אוטומציה: פעילה': 'Automatización: activa',
  'אוטומציה: כבויה': 'Automatización: apagada',
  'פלאש: דולק': 'Flash: encendido',
  'פלאש טאבלט': 'Flash del tablet',
  'עצור השמעה': 'Parar sonido',

  // Camera toolbar
  'שתי המצלמות': 'Las dos cámaras',
  ספות: 'Sofás',
  מרחב: 'Habitación',
  'סימון AI': 'Marcas IA',
  'מצלמת ספות': 'Cámara de los sofás',
  'מצלמת מרחב': 'Cámara de la habitación',
  מקליט: 'Grabando',
  מצלמה: 'Cámara',
  הגדל: 'Ampliar',

  // Talk panel
  'משדר לטאבלט בלייב…': 'Hablando al tablet en vivo…',
  'החזק ודבר לכלבים': 'Mantén pulsado y habla a los perros',
  'שידור ישיר לרמקולים של הטאבלט': 'Envío directo al altavoz del tablet',
  עצור: 'Parar',
  רציף: 'Continuo',
  'שומע בית': 'Escuchando',
  'שמע בית': 'Escuchar casa',
  'שמע את המיקרופון של הטאבלט בבית': 'Escucha el micrófono del tablet en casa',

  // Tabs
  קול: 'Voz',
  סרטונים: 'Vídeos',
  'ספות ופלאש': 'Sofás y flash',
  יומן: 'Registro',

  // Recordings tab
  'רצף הקלטות קוליות אוטומטי לטאבלט': 'Secuencia automática de grabaciones de voz al tablet',
  'כשבויקה או אסמה עולים/מתקרבים לספות, הטאבלט משמיע את ההקלטות בפול ווליום לפי הסדר בלולאה עד שהם יורדים.':
    'Cuando Boyka o Esmeh suben o se acercan a los sofás, el tablet reproduce las grabaciones a volumen máximo, en orden y en bucle, hasta que bajan.',
  'מה יושמע כשבויקה נכנס לפריים?': '¿Qué suena cuando Boyka entra en la imagen?',
  כבוי: 'Apagado',
  'פעם אחת': 'Una vez',
  'כמה ברצף': 'Varias seguidas',
  'לופ עד שיוצא': 'Bucle hasta que sales',
  'איזו הקלטה תושמע ראשונה?': '¿Qué grabación suena primero?',
  'לפי הסדר ברשימה': 'Según el orden de la lista',
  'כמה הקלטות ברצף?': '¿Cuántas grabaciones seguidas?',
  'מתי זה מופעל?': '¿Cuándo se activa?',
  'באזור הספות': 'En la zona de los sofás',
  'בכל הפריים': 'En toda la imagen',
  'שם ההקלטה (למשל: בויקה רד מהספה!)': 'Nombre (ej.: ¡Boyka, baja del sofá!)',
  'עצור ושמור': 'Parar y guardar',
  'הקלט קול': 'Grabar voz',
  'או העלה קובץ שמע (MP3 / WAV / M4A)': 'O sube un archivo de audio (MP3 / WAV / M4A)',
  'מתנגן עכשיו בטאבלט!': '¡Suena ahora en el tablet!',
  'נגן עכשיו בטאבלט לבדיקה': 'Reproducir ahora en el tablet',
  'מחק הקלטה': 'Borrar grabación',
  'בויקה! אסמה! רדו מהספה!': '¡Boyka! ¡Esmeh! ¡Bajad del sofá!',
  'הקלטה קולית': 'Grabación de voz',

  // Clips tab
  'הקלטות תנועה דחוסות (Google Drive)': 'Grabaciones de movimiento comprimidas (Google Drive)',
  'רענן רשימה': 'Actualizar lista',
  'סנכרון Google Drive פעיל': 'Sincronización con Google Drive activa',
  'שמירה מקומית באסוס (Drive ממתין לחיבור)': 'Guardado local en el Asus (Drive pendiente)',
  'פתח תיקיית ההקלטות ב-Google Drive': 'Abrir la carpeta de grabaciones en Google Drive',
  'אין עדיין הקלטות תנועה — בכל פעם שתהיה תזוזה יישמר כאן סרטון MP4 דחוס ויעלה ל-Drive.':
    'Todavía no hay grabaciones — cada vez que haya movimiento se guardará un vídeo MP4 comprimido y se subirá a Drive.',
  'תנועה בספות': 'movimiento en los sofás',
  'תנועה בחדר': 'movimiento en la habitación',
  'ב-Google Drive': 'en Google Drive',
  מקומי: 'local',
  'צפה בסרטון': 'Ver vídeo',
  'העלה ל-Google Drive': 'Subir a Google Drive',
  הורד: 'Descargar',
  'מחק סרטון': 'Borrar vídeo',

  // Zones tab
  'אזור הספות, פלאש בחושך והקלטות תנועה': 'Zona de los sofás, flash en la oscuridad y grabaciones',
  'איזו מצלמה צופה על הספות?': '¿Qué cámara mira los sofás?',
  'טאבלט = ספות (+ פלאש!)': 'Tablet = sofás (+ ¡flash!)',
  'GoPro 8 = ספות': 'GoPro 8 = sofás',
  '🔦 פלאש אוטומטי בטאבלט לצילום בחושך': '🔦 Flash automático en el tablet para la oscuridad',
  'הדלק פלאש אוטומטית כשבויקה או אסמה זזים באזור הספות':
    'Encender el flash cuando Boyka o Esmeh se mueven en la zona de los sofás',
  'אם לטאבלט אין פלאש LED אחורי — האר את המסך בלבן מלא':
    'Si el tablet no tiene flash LED trasero — iluminar con la pantalla en blanco',
  '🎥 הקלטת תנועה דחוסה + Google Drive': '🎥 Grabación de movimiento comprimida + Google Drive',
  'הקלט וידאו דחוס אוטומטית בכל זיהוי תזוזה': 'Grabar vídeo comprimido automáticamente con cada movimiento',
  'העלה אוטומטית כל הקלטה לתיקיית Google Drive': 'Subir cada grabación a la carpeta de Google Drive',
  '🤖 כוונון AI לבויקה ואסמה': '🤖 Ajustes de IA para Boyka y Esmeh',
  'אל תפעיל הקלטות/פלאש כשאביב או יולי מופיעים בחדר':
    'No activar grabaciones ni flash cuando Aviv o Yuli están en la habitación',
  'מצב וויפט מכורבל (זיהוי משופר כשבויקה מתכדרר על הספה)':
    'Modo galgo acurrucado (mejor detección cuando Boyka se hace una bola en el sofá)',
  'משך השארת הפלאש דולק': 'Duración del flash',
  'רגישות תנועה (נמוך = רגיש יותר)': 'Sensibilidad al movimiento (bajo = más sensible)',
  'סף ביטחון AI': 'Umbral de confianza IA',

  // Events tab
  'יומן אירועי ספה — בויקה ואסמה': 'Registro de eventos del sofá — Boyka y Esmeh',
  נקה: 'Limpiar',
  'אין אירועים עדיין — בויקה ואסמה מתנהגים יפה 🐾':
    'Sin eventos todavía — Boyka y Esmeh se portan bien 🐾',
  'צילום אירוע': 'Foto del evento',

  // Units and short labels
  'השהייה בין הקלטה להקלטה ברצף': 'Pausa entre grabaciones',
  'הגברת ווליום רמקול טאבלט': 'Volumen del altavoz del tablet',

  // Errors
  'לא ניתן להתחבר למוח על המחשב (אסוס). ודא שהתוכנה רצה במחשב.':
    'No se puede conectar con el cerebro en el PC (Asus). Comprueba que el programa está encendido.',
  'אין חיבור למוח כרגע': 'No hay conexión con el cerebro ahora',
  'גישה למיקרופון נחסמה': 'Acceso al micrófono bloqueado',
  'לא ניתן להקליט קול מהטלפון': 'No se puede grabar audio del teléfono',
  'אין מצלמה מחוברת כרגע': 'No hay ninguna cámara conectada ahora',
  'פתח את הקישור בטאבלט ולחץ "הפעל טאבלט"': 'Abre el enlace en el tablet y pulsa "Iniciar tablet"',
  'אין חיבור למוח — המצלמה לא מגיעה לטלפונים': 'Sin conexión al cerebro — la cámara no llega a los teléfonos',
  'הטאבלט לא מחובר למוח — הדיבור לא יישמע שם':
    'El tablet no está conectado al cerebro — no se oirá tu voz allí',
  'אפשר התראות בדפדפן': 'Permitir notificaciones del navegador',
  'נסה עכשיו': 'Probar ahora',
  'עצור ניסיון': 'Parar prueba',
  'בודק… (לופ נעצר לבד אחרי 10 שניות)': 'Probando… (el bucle se para solo tras 10 s)',
  'מפעיל ניסיון בטאבלט לפי המצב שנבחר (בלופ נעצר אוטומטית אחרי 10 שניות)':
    'Prueba en el tablet el modo elegido (en bucle se para automáticamente a los 10 segundos)',

  // Automation panel
  'ניהול מכשירים מאושרים ואבטחה': 'Dispositivos autorizados y seguridad',
  'הגדרות אוטומציה: השמעה אוטומטית בכניסה לאזור הירוק': 'Automatización de voz y detección de Boyka',
  'האוטומציה כבויה — הדלק את המתג הראשי כדי שהקלטות יושמעו אוטומטית.':
    'La automatización está apagada — actívala para reproducir grabaciones automáticamente.',
  'מצב ההשמעה מוגדר כ״כבוי״ — בחר ״פעם אחת״, ״כמה ברצף״ או ״לופ עד שיוצא״.':
    'El modo de reproducción está apagado — elige una vez, varias seguidas o bucle.',
  'זוהה אדם בחדר ולכן ההשמעה האוטומטית מושהית כרגע (אפשר לבטל למטה לצורך בדיקה).':
    'Hay una persona en la habitación; el audio automático está en pausa.',
  'דיבור ישיר פעיל כרגע — ההשמעה האוטומטית מושהית.':
    'Habla en vivo activa — audio automático en pausa.',
  'אין אף הקלטה מסומנת כפעילה (V) — סמן לפחות הקלטה אחת.':
    'No hay ninguna grabación activada — marca al menos una.',
  'הטאבלט לא מחובר למוח כרגע — פתח את מסך הטאבלט ולחץ ״הפעל טאבלט״ כדי שיישמע קול.':
    'El tablet no está conectado — abre la pantalla del tablet y pulsa Iniciar.',
  'הניסיון נעצר.': 'Prueba detenida.',
  'הניסיון נשלח לטאבלט! (במצב לופ נעצר אוטומטית אחרי 10 שניות).':
    'Prueba enviada al tablet (en bucle se detiene sola tras 10s).',
  'הטאבלט לא מחובר כרגע — חבר את הטאבלט כדי לשמוע.':
    'El tablet no está conectado: conecta el tablet para oír el sonido.',
  'האוטומציה לא הופעלה.': 'No se activó la regla.',
  'הטריגר האוטומטי עבד': 'Regla activada',
  'אבל הטאבלט לא מחובר לרמקול כרגע.': 'pero el tablet no está conectado.',
  'עובד! סימולציית כניסה לאזור הירוק הפעילה אוטומטית את': '¡Éxito! Zona verde activada → reproduciendo',
  'בטאבלט!': 'en el tablet.',
  'נוספו': 'foto(s) de Boyka añadidas al perfil visual.',
  'תמונות של בויקה לפרופיל הזיהוי! הזיהוי עודכן מיידית.': '',
  'הפריים הנוכחי נשמר כתמונת אימון לבויקה!': 'Foto en vivo guardada para mejorar la detección de Boyka.',
  'שגיאת שמע בטאבלט:': 'Error de audio en el tablet:',
  'הפעלה אוטומטית אחרונה:': 'Última activación automática: ',
  '1. מתי ההקלטה תופעל אוטומטית?': '1. ¿Cuándo se activa la grabación?',
  '🟢 שבויקה נכנס לאזור הירוק (ספות)': '🟢 Al entrar en la zona verde (sofás)',
  '📷 בכל מקום בפריים': '📷 En cualquier parte de la imagen',
  '2. איך יושמע כשבויקה נכנס לטווח?': '2. ¿Cómo se reproduce al detectarlo?',
  'לופ עד שיוצא ': 'Bucle hasta que sale ',
  '3. איזו הקלטה תושמע ראשונה?': '3. ¿Qué grabación suena primero?',
  'לפי הסדר ברשימה ': 'Según el orden de la lista ',
  '(כבויה — תופעל בבחירה)': '(desactivada)',
  'כמה הקלטות יושמעו ברצף?': '¿Cuántas grabaciones seguidas?',
  'בדוק טריגר אזור ירוק (אוטומציה מלאה)': 'Simular entrada en zona verde',
  'זמן אישור לפני השמעה (מהיר יותר = מגיב מיד)': 'Tiempo de confirmación al entrar',
  'זמן שקט אחרי ירידה מהספה עד עצירה': 'Espera antes de parar al bajar',
  'השהייה בין הקלטה להקלטה': 'Pausa entre grabaciones',
  'התראת בכי או רעש חזק מהמיקרופון של הטאבלט': 'Alerta de llanto o ruido fuerte (micrófono del tablet)',
  'שלח התראה לטלפונים כשנשמע בכי או רעש חזק': 'Avisar en el móvil cuando se oye llanto o un ruido fuerte',
  'רגישות נמוכה': 'Baja',
  'רגישות בינונית': 'Media',
  'רגישות גבוהה': 'Alta',
  'מנגנון זיהוי משופר לבויקה (וויפט מנומר)': 'Mejora de detección de Boyka (Whippet)',
  'פרופיל חזותי מכויל לבויקה (פרווה לבנה-מנומרת) + זום אוטומטי על האזור הירוק':
    'Perfil visual calibrado de Boyka + zoom automático en la zona verde',
  'מצב וויפט מכורבל/מנומר (מזהה גם כשבויקה מתכדרר או מצולם מהצד)':
    'Modo Whippet acurrucado / atigrado (evita falsos negativos)',
  'השהה אוטומציה כשיש אדם בחדר (כבה זמנית אם אתה עומד ליד בויקה בזמן בדיקה!)':
    'Pausar automatización cuando Aviv o Yuli están en la habitación',
  'סף ביטחון AI (נמוך יותר = מזהה את בויקה בקלות יותר)': 'Umbral de confianza IA (menor = más sensible)',
  'פרופיל בויקה מכויל (כיול בסיס מתמונות בויקה +': 'Perfil de Boyka activo',
  'תמונות נוספות)': 'fotos añadidas + calibración base)',
  'העלה תמונות של בויקה (מגוגל פוטוס / גלריה)': 'Subir fotos de Boyka (Google Photos / galería)',
  'שמור פריים חי כאימון': 'Guardar foto actual de la cámara',
  'מחק תמונה': 'Eliminar foto',

  // Device manager
  רענן: 'Actualizar',
  התנתק: 'Salir',
  'צור קישור הזמנה חד-פעמי לכל טלפון או טאבלט. ניתן לבטל מכשיר בודד בכל רגע בלי לנתק את שאר המכשירים.':
    'Crea un enlace de invitación de un solo uso para cada teléfono o tablet. Puedes revocar cualquier dispositivo sin afectar a los demás.',
  'שם המכשיר (למשל: אייפון אביב / סמסונג יולי)': 'Nombre del dispositivo (ej. iPhone de Aviv)',
  'צור קישור הזמנה חד-פעמי (תוקף 24 שעות)': 'Crear enlace de invitación (1 uso, 24h)',
  'קישור הזמנה חד-פעמי מוכן:': 'Enlace de un solo uso listo:',
  'העתק קישור הזמנה': 'Copiar enlace',
  'מכשיר נוכחי': 'Este dispositivo',
  בוטל: 'Revocado',
  'פעיל מאז': 'Activo desde',
  'בטל גישה למכשיר זה': 'Revocar este dispositivo',
  בטל: 'Revocar',
  מבוטל: 'Revocado',
  'הסתר יומן כניסות': 'Ocultar registro de accesos',
  'הצג יומן כניסות': 'Ver registro de accesos',

  // Sofa zone editor
  'ספה ראשית': 'Sofá principal',
  'הוסף ספה': 'Añadir sofá',
  'גרור את הנקודות הירוקות על גבולות הספה, או לחץ על התמונה כדי להוסיף פינות חדשות.':
    'Arrastra los puntos verdes a los bordes del sofá, o toca la imagen para añadir esquinas nuevas.',
  'תצוגת מצלמת הספות': 'Vista de la cámara de los sofás',
  'טווח התקרבות לספות (שוליים סביב הספה):': 'Margen de aproximación a los sofás:',
  '0% = רק כשבויקה ממש על הספה • 8%–15% = מזהה גם כשהוא מתקרב ומתכונן לקפוץ':
    '0% = solo cuando Boyka está sobre el sofá • 8%–15% = detecta también cuando se acerca',
  'נקה נקודות': 'Borrar puntos',
  'מחק ספה זו': 'Borrar este sofá',
  'נשמר במוח!': '¡Guardado!',
  'שומר…': 'Guardando…',
  'שמור אזור ספות *': 'Guardar zona de sofás *',
  'שמור אזור ספות': 'Guardar zona de sofás',

  // PC dashboard
  'מרכז הבקרה המקומי (מחשב אסוס)': 'Centro de control local (PC Asus)',
  'מנוע AI': 'Motor IA',
  'צופים מחוברים': 'Espectadores conectados',
  'הגנת ספות פעילה': 'Protección de sofás activa',
  'הגנת ספות כבויה': 'Protección de sofás apagada',
  'שידור חי משתי המצלמות': 'Vídeo en vivo de las dos cámaras',
  'רענן זרם מצלמה': 'Actualizar cámara',
  '🚨 בויקה באזור הספות!': '🚨 ¡Boyka está en la zona de los sofás!',
  '🐾 בויקה זוהה (מחוץ לספה)': '🐾 Boyka detectada (fuera del sofá)',
  'סורק את הספות…': 'Escaneando los sofás…',
  'מצלמת טאבלט': 'Cámara del tablet',
  'ממתין לשידור מהטאבלט': 'Esperando emisión del tablet',
  'פתח את הקישור בטאבלט ולחץ "הפעל טאבלט" — השידור יופיע כאן אוטומטית':
    'Abre el enlace en el tablet y pulsa "Iniciar tablet" — la emisión aparecerá aquí automáticamente',
  'ספות + AI': 'Sofás + IA',
  'ממתין לוידאו': 'Esperando vídeo',
  'רמקול מחובר': 'Altavoz conectado',
  'רמקול מנותק': 'Altavoz desconectado',
  'GoPro / מצלמת מרחב': 'GoPro / cámara de la habitación',
  'מצלמת המרחב (GoPro או מצלמת USB)': 'Cámara de la habitación (GoPro o cámara USB)',
  'המצלמה הזו היא המצלמה השנייה. אם אין מצלמה מחוברת, כבה אותה כאן — אחרת היא תציג את המצלמה המובנית של המחשב כאילו הייתה GoPro.':
    'Esta cámara es la segunda cámara. Si no hay cámara conectada, apágala aquí — si no, mostrará la cámara integrada del PC como si fuera GoPro.',
  'סטטוס נוכחי:': 'Estado actual:',
  'חיבור GoPro:': 'Conexión GoPro:',
  'דגמי HERO8+ מתחברים ב-USB-C עם GoPro Webcam. לדגמי GoPro ותיקים עם Mini-USB / Micro-USB (USB-B) יש לחבר דרך מתאם HDMI-ל-USB (Capture Card) או להזין את זרם ה-Wi-Fi (udp://@:8554) למטה.':
    'Los modelos HERO8+ se conectan por USB-C con GoPro Webcam. Para modelos GoPro antiguos con Mini-USB / Micro-USB (USB-B), usa un adaptador HDMI a USB (Capture Card) o introduce el flujo Wi-Fi (udp://@:8554) abajo.',
  'סורק מצלמות USB…': 'Escaneando cámaras USB…',
  'סרוק מצלמות USB / GoPro': 'Buscar cámaras USB / GoPro',
  'חבר GoPro USB API ישיר': 'Conectar GoPro USB API directo',
  'כבה מצלמת מרחב (טאבלט בלבד)': 'Apagar cámara de la habitación (solo tablet)',
  'בחר מצלמה שזוהתה:': 'Elige una cámara detectada:',
  'או הזן כתובת זרם מותאמת (Wi-Fi UDP / RTSP):': 'O introduce una dirección de vídeo (Wi-Fi UDP / RTSP):',
  'udp://@:8554 או 0 או 1': 'udp://@:8554 o 0 o 1',
  חבר: 'Conectar',
  'סימון אזור הספות והטווח': 'Marcar zona de sofás y margen',
  'מנהרת Cloudflare קבועה פעילה:': 'Túnel Cloudflare permanente activo:',
  'השרת מאזין כרגע רק ל-': 'El servidor escucha solo en ',
  ' (אבטחה מלאה). לגישה מרחוק ב-HTTPS דרך מנהרה קבועה + Cloudflare Access, שמור את הטוקן ב-':
    ' (seguridad total). Para acceso remoto HTTPS con túnel permanente + Cloudflare Access, guarda el token en ',
  ' לפי ההוראות ב-': ' según las instrucciones en ',
  'חיבור מהיר של הטאבלט והטלפונים של אביב ויולי (QR)': 'Conexión rápida del tablet y los teléfonos de Aviv y Yuli (QR)',
  '1. טאבלט בבית (מצלמה + רמקול)': '1. Tablet en casa (cámara + altavoz)',
  '2. הטלפון של אביב': '2. Teléfono de Aviv',
  '3. הטלפון של יולי': '3. Teléfono de Yuli',
  'QR טאבלט': 'QR tablet',
  'QR אביב': 'QR Aviv',
  'QR יולי': 'QR Yuli',
  'העתק קישור לטאבלט': 'Copiar enlace del tablet',
  'העתק קישור לאביב': 'Copiar enlace de Aviv',
  'העתק קישור ליולי': 'Copiar enlace de Yuli',

  // Tablet screen
  'מוכן — לחץ להפעלת מצלמה, פלאש ורמקול בפול ווליום':
    'Listo — pulsa para iniciar cámara, flash y altavoz a máximo volumen',
  'מפעיל מצלמה, פלאש, מיקרופון ורמקול בפול ווליום…':
    'Iniciando cámara, flash, micrófono y altavoz a máximo volumen…',
  'מחובר למוח באסוס — משדר מצלמה, פלאש אוטומטי ורמקול בפול ווליום':
    'Conectado al cerebro en el Asus — emitiendo cámara, flash automático y altavoz a máximo volumen',
  'אין חיבור למוח': 'Sin conexión al cerebro',
  'אין חיבור למוח — מנסה שוב בכתובת': 'Sin conexión al cerebro — reintentando en',
  'המצלמה לא נטענה בדף': 'La cámara no cargó en la página',
  'המצלמה לא נותנת תמונה — מנסה שוב': 'La cámara no da imagen — reintentando',
  'הרשת איטית — שולח פחות תמונות': 'Red lenta — enviando menos imágenes',
  'שולח תמונות': 'Enviando imágenes',
  'הדפדפן חסם את המצלמה. פתח בכרום או באפליקציה את התפריט ⋮ ← הגדרות אתר ← הרשאות ← מצלמה ← אפשר, ואז לחץ שוב על הכפתור.':
    'El navegador bloqueó la cámara. En Chrome o la app abre el menú ⋮ ← Configuración del sitio ← Permisos ← Cámara ← Permitir, y pulsa el botón otra vez.',
  'המצלמה תפוסה על ידי חלון או אפליקציה אחרת. סגור לגמרי כל לשונית של Esmeh בכרום (וגם את האפליקציה הפתוחה ברקע), ואז לחץ שוב על הכפתור.':
    'La cámara está ocupada por otra ventana o app. Cierra todas las pestañas de Esmeh en Chrome (y la app en segundo plano) y pulsa el botón otra vez.',
  'לא נמצאה מצלמה בטאבלט הזה.': 'No se encontró cámara en este tablet.',
  'לא ניתן להפעיל את מצלמת הטאבלט': 'No se puede iniciar la cámara del tablet',
  'המיקרופון חסום בטאבלט — אשר הרשאת מיקרופון לאתר בדפדפן (⋮ ← הגדרות אתר ← הרשאות ← מיקרופון) ואז לחץ שוב על הפעל טאבלט':
    'El micrófono está bloqueado en el tablet — permite el micrófono en el navegador (⋮ ← Configuración del sitio ← Permisos ← Micrófono) y pulsa Iniciar tablet otra vez',
  'המיקרופון בטאבלט לא זמין — שמע הבית והתראות הקול לא יעבדו':
    'El micrófono del tablet no está disponible — escuchar la casa y las alertas de voz no funcionarán',
  'הטאבלט לא הצליח לפענח את קובץ השמע': 'El tablet no pudo reproducir el archivo de audio',
  'הדפדפן חסם ניגון אוטומטי — גע במסך הטאבלט פעם אחת כדי לאפשר קול':
    'El navegador bloqueó la reproducción automática — toca la pantalla del tablet una vez para permitir sonido',
  'הקלטה': 'Grabación',
  'תאורת פלאש פעילה לצילום בחושך': '🔦 Luz de flash activa para grabar en la oscuridad',
  'כבה פלאש': 'Apagar flash',
  'טאבלט מחובר למוח באסוס • רמקול + פלאש אוטומטי מוכנים': 'Tablet conectado al cerebro en Asus • altavoz + flash automático listos',
  '🔦 פלאש דולק (זוהה תנועה בספות)': '🔦 Flash encendido (movimiento en los sofás)',
  'משמיע לבויקה/אסמה:': 'Reproduciendo para Boyka/Esmeh:',
  'מדבר/ת עכשיו בלייב…': 'está hablando en vivo…',
  'גע בכל מקום במסך להארה': 'Toca cualquier parte de la pantalla para iluminar',
  'טאבלט — מצלמה, פלאש ורמקול': 'Tablet — cámara, flash y altavoz',
  'מחובר למוח במחשב אסוס': 'Conectado al cerebro en el PC Asus',
  'הפעלת עמדת הטאבלט (מצלמה + פלאש + רמקול)': 'Iniciar puesto del tablet (cámara + flash + altavoz)',
  'העלה את עוצמת המדיה בטאבלט ל-100% (פול ווליום) ולחץ למטה. כשהמוח מזהה תנועה של בויקה או אסמה בספות בחושך, הטאבלט ידליק אוטומטית את הפלאש (או תאורת מסך חזקה אם אין פלאש אחורי)!':
    'Sube el volumen multimedia del tablet al 100% y pulsa abajo. Cuando el cerebro detecta movimiento de Boyka o Esmeh en los sofás a oscuras, el tablet enciende el flash automáticamente (o luz fuerte de pantalla si no hay flash trasero).',
  'משדר למוח באסוס': 'Emitiendo al cerebro en Asus',
  'נשלחו': 'enviadas',
  'המוח קיבל': 'el cerebro recibió',
  '🔦 פלאש LED זמין': '🔦 Flash LED disponible',
  '🎤 מיקרופון פועל': '🎤 Micrófono activo',
  '🔦 פלאש דולק!': '🔦 ¡Flash encendido!',
  'מסך ער': 'Pantalla encendida',
  'מדבר/ת בלייב מהטלפון…': 'está hablando en vivo desde el teléfono…',
  '🔊 משמיע בפול ווליום:': '🔊 Reproduciendo a máximo volumen:',
  'מצלמה אחורית': 'Cámara trasera',
  'מצלמה קדמית': 'Cámara frontal',
  'בדוק פלאש': 'Probar flash',
  'בדוק קול': 'Probar sonido',
  'מסך כהה': 'Pantalla oscura',

  // Home and start screens
  'Esmeh — בויקה 🐾': 'Esmeh — Boyka 🐾',
  'שתי מצלמות (GoPro 8 + טאבלט), זיהוי ספות AI ודיבור בלייב':
    'Dos cámaras (GoPro 8 + tablet), detección de sofás con IA y habla en vivo',
  '📱 האפליקציה מותקנת במכשיר הזה': '📱 La app está instalada en este dispositivo',
  'בחר אם זה הטאבלט או הטלפון — הבחירה נשמרת לפתיחה הבאה':
    'Elige si es el tablet o el teléfono — la elección se guarda para la próxima vez',
  'בחר את המכשיר הזה': 'Elegir este dispositivo',
  '✅ מחובר ישירות למוח במחשב האסוס': '✅ Conectado directo al cerebro en el PC Asus',
  '🧠 מצב מוח מקומי (מחשב אסוס + GoPro 8 + טאבלט)': '🧠 Modo cerebro local (PC Asus + GoPro 8 + tablet)',
  'בחר מכשיר לכניסה מהירה': 'Elige un dispositivo para entrar rápido',
  'כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS מה-QR)': 'Dirección del cerebro en el PC (Asus — HTTPS del QR)',
  'מי צופה מהטלפון?': '¿Quién mira desde el teléfono?',
  אביב: 'Aviv',
  יולי: 'Yuli',
  'כניסה לטלפון של': 'Entrar al teléfono de',
  '(צפייה בשתי המצלמות + דיבור)': '(ver las dos cámaras + hablar)',
  'טאבלט בבית': 'Tablet en casa',
  'מצלמה + רמקול בפול ווליום': 'Cámara + altavoz a máximo volumen',
  'מרכז בקרה (אסוס)': 'Centro de control (Asus)',
  'הגדרת GoPro, ספות ו-QR': 'Configurar GoPro, sofás y QR',
  'הסתר מצב ישיר בלי מחשב (טאבלט ↔ טלפון)': 'Ocultar modo directo sin PC (tablet ↔ teléfono)',
  'מצב ישיר בלי מחשב (טאבלט ↔ טלפון)': 'Modo directo sin PC (tablet ↔ teléfono)',
  'מצלמה + רמקול ישיר': 'Cámara + altavoz directo',
  'צפייה ישירה בטאבלט': 'Ver directo en el tablet',
  'קוד חדר פרטי': 'Código de sala privada',
  'צור קוד חדר אקראי חדש': 'Crear código de sala aleatorio',
  'צור קוד אקראי': 'Crear código aleatorio',
  'קוד PIN פרטי (אופציונלי)': 'PIN privado (opcional)',
  'הוסף קוד PIN': 'Añadir código PIN',
  'התחבר אוטומטית בפתיחה': 'Entrar automáticamente al abrir',
  'הצהרת שימוש חוקי (חוק האזנת סתר וחוק הגנת הפרטיות):':
    'Declaración de uso legal (Ley de escuchas y Ley de privacidad):',
  'אני מצהיר/ה שהניטור מתבצע בביתי הפרטי לניטור חיית המחמד בלבד, ובידיעת כל בני הבית.':
    'Declaro que el monitoreo se realiza en mi casa privada solo para mi mascota y con conocimiento de todos los habitantes.',
  'יש לאשר את הצהרת הניטור החוקי (חוק האזנת סתר וחוק הגנת הפרטיות) לפני ההפעלה.':
    'Debes aceptar la declaración de monitoreo legal antes de iniciar.',
  'היכנס במצב ישיר': 'Entrar en modo directo',
  'הצג קוד QR': 'Mostrar código QR',
  'מה המכשיר הזה?': '¿Qué es este dispositivo?',
  'הבחירה נשמרת — בפתיחה הבאה האפליקציה תיכנס ישר למסך הנכון':
    'La elección se guarda — la próxima vez la app abrirá la pantalla correcta',
  'כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS)': 'Dirección del cerebro en el PC (Asus — HTTPS)',
  'בחר את התפקיד של המכשיר': 'Elige el papel del dispositivo',
  'טאבלט בבית או טלפון לצפייה': 'Tablet en casa o teléfono para ver',
  'מצלמה, פלאש ורמקול בפול ווליום': 'Cámara, flash y altavoz a máximo volumen',
  'טלפון שלי': 'Mi teléfono',
  'צפייה במצלמות ודיבור בלייב': 'Ver cámaras y hablar en vivo',
  'מסך הבית הרגיל': 'Pantalla de inicio normal',

  // Language switcher
  שפה: 'Idioma',
  'בחר שפת ממשק': 'Elegir idioma de la interfaz',
  עברית: 'Heberá',
  אנגלית: 'Inglés',
  ספרדית: 'Español',

  // QR modal
  'חיבור טלפון בקליק (QR)': 'Conexión del teléfono con un toque (QR)',
  'סגור חלון QR': 'Cerrar ventana QR',
  'סרוק מהאייפון או מהסמסונג עם המצלמה הרגילה — הטלפון ייכנס ישירות לשידור וישמור את החיבור אוטומטית.':
    'Escanea desde el iPhone o Samsung con la cámara normal — el teléfono entrará directo a la emisión y guardará la conexión automáticamente.',
  'קוד QR לחיבור הטלפון': 'Código QR para conectar el teléfono',
  'טוען קוד…': 'Cargando código…',
  'קוד חדר:': 'Código de sala:',
  '• PIN מופעל': '• PIN activado',
  'שלח לוואטסאפ / שתף קישור': 'Enviar por WhatsApp / compartir enlace',
  'הקישור הועתק!': '¡Enlace copiado!',
  'העתק קישור ישיר': 'Copiar enlace directo',
  'קישור חיבור ישיר למצלמת הכלבה (Esmeh) — חדר': 'Enlace de conexión directa a la cámara de la perra (Esmeh) — sala',
  'Esmeh — מצלמת הכלבה': 'Esmeh — cámara de la perra',

  // Privacy banner
  'הודעת פרטיות ואחסון מקומי': 'Aviso de privacidad y almacenamiento local',
  'שקיפות פרטיות (תיקון 13 וחוק האזנת סתר):': 'Transparencia de privacidad (enmienda 13 y Ley de escuchas):',
  'ההגדרות (קוד חדר, PIN, העדפות שמע ונגישות) נשמרות מקומית בדפדפן. התראות דחיפה (ntfy) ורענון חירום נשלחים רק בהגדרתך.':
    'Los ajustes (código de sala, PIN, preferencias de audio y accesibilidad) se guardan localmente en el navegador. Las notificaciones push (ntfy) y el refresco de emergencia se envían solo si los configuras.',
  'מדיניות פרטיות': 'Política de privacidad',
  אישור: 'Aceptar',
  'אחסון חיוני בלבד': 'Solo almacenamiento esencial',

  // Accessibility widget
  'פתח תפריט נגישות (Alt+A)': 'Abrir menú de accesibilidad (Alt+A)',
  נגישות: 'Accesibilidad',
  'תפריט נגישות · Esmeh': 'Menú de accesibilidad · Esmeh',
  'ת״י 5568 ברמת AA · קיצור: Alt + A': 'SI 5568 nivel AA · atajo: Alt + A',
  'סגור תפריט נגישות': 'Cerrar menú de accesibilidad',
  'גודל גופן': 'Tamaño de letra',
  'הקטן גופן': 'Reducir letra',
  'אפס גודל גופן': 'Restablecer tamaño de letra',
  'הגדל גופן': 'Aumentar letra',
  'ניגודיות גבוהה': 'Alto contraste',
  'גווני אפור': 'Escala de grises',
  'הדגשת קישורים וכותרות': 'Resaltar enlaces y títulos',
  'גופן קריא': 'Fuente legible',
  'עצירת הנפשות': 'Detener animaciones',
  'סמן מוגדל': 'Cursor grande',
  'איפוס הגדרות נגישות': 'Restablecer accesibilidad',

  // Legal modal
  'הצהרת נגישות · ת״י 5568 (AA)': 'Declaración de accesibilidad · SI 5568 (AA)',
  'מדיניות פרטיות · תיקון 13 לחוק הגנת הפרטיות': 'Política de privacidad · Enmienda 13 de la Ley de privacidad',
  'תנאי שימוש וגילוי הקלטה וניטור בישראל': 'Condiciones de uso y aviso de grabación y monitoreo en Israel',
  'סגור חלון': 'Cerrar ventana',
  'ספה': 'Sofá',
  'טלפון חדש': 'Teléfono nuevo'
}

export const EN: Record<string, string> = {
  // Common
  ראשי: 'Home',
  'מסך ראשי': 'Home screen',
  מפה: 'Map',
  סגור: 'Close',
  'סגור סרטון': 'Close video',
  'תמונה מוגדלת': 'Enlarged image',
  מחובר: 'Connected',
  ממתין: 'Waiting',
  'לא מחובר': 'Not connected',
  'טוען…': 'Loading…',
  'בודק…': 'Checking…',
  'הועתק!': 'Copied!',
  טלפון: 'Phone',
  טאבלט: 'Tablet',
  שניות: 'seconds',
  'הפעל טאבלט': 'Start tablet',
  'הפעל טאבלט (מצלמה + פלאש + רמקול)': 'Start tablet (camera + flash + speaker)',

  // App footer
  'דלג לתוכן הראשי': 'Skip to main content',
  'קישורים משפטיים ונגישות': 'Legal and accessibility links',
  'ניטור חיות מחמד בבית פרטי בלבד (חוק האזנת סתר תשל״ט-1979 וחוק הגנת הפרטיות תיקון 13)':
    'Pet monitoring in a private home only (Wiretap Law 1979 and Privacy Law Amendment 13)',
  'ניווט משפטי ונגישות': 'Legal and accessibility navigation',
  'תפריט נגישות': 'Accessibility menu',
  'הצהרת נגישות (ת״י 5568)': 'Accessibility statement (SI 5568)',
  'מדיניות פרטיות (תיקון 13)': 'Privacy policy (Amendment 13)',
  'תנאי שימוש וגילוי ניטור': 'Terms of use and monitoring notice',

  // Install banner
  'התקנה כאפליקציה במכשיר': 'Install as an app on this device',
  'התקן את Esmeh על מסך הבית לגישה מהירה ומסך מלא (מומלץ לטאבלט ולסמסונג).':
    'Install Esmeh on the home screen for quick access and full screen (recommended for tablet and Samsung).',
  'התקן אפליקציה בלחיצה': 'Install app with one tap',
  'באייפון (Safari): לחץ על כפתור השיתוף': 'On iPhone (Safari): tap the Share button',
  שיתוף: 'Share',
  'למטה ← בחר': 'below ← choose',
  '״הוסף למסך הבית״': '"Add to Home Screen"',
  'ב-Chrome (טאבלט / סמסונג): לחץ על תפריט': 'In Chrome (tablet / Samsung): tap the menu',
  'למעלה ← בחר': 'above ← choose',
  '״התקן אפליקציה״': '"Install app"',
  'או': 'or',

  // Phone viewer header
  'בויקה ואסמה — ניטור חי': 'Boyka and Esmeh — live monitoring',
  'מחובר למוח באסוס': 'Connected to the brain on the Asus',
  'מתחבר…': 'Connecting…',
  'החלף שם משתמש (אביב / יולי)': 'Switch user (Aviv / Yuli)',

  // Status banner
  'בויקה / אסמה': 'Boyka / Esmeh',
  'באזור הספות! משמיע הקלטות בטאבלט…': 'is on the sofas! Playing recordings on the tablet…',
  'לא על הספות — הגנה פעילה': 'is not on the sofas — protection active',
  'הגנת הספות האוטומטית כבויה כרגע': 'Automatic sofa protection is off',
  'מדבר/ת עכשיו בטאבלט': 'is speaking on the tablet now',
  'פלאש הטאבלט דולק כרגע להארת הספות': '🔦 Tablet flash is on to light the sofas',
  'זוהה אדם בחדר — ההשמעה האוטומטית מושהית': 'A person is in the room — automatic playback is paused',
  'רמקול טאבלט מחובר': 'Tablet speaker connected',
  'הטאבלט לא מחובר כרגע — פתח מצב טאבלט': '⚠️ Tablet is not connected — open tablet mode',
  'אוטומציה: פעילה': 'Automation: active',
  'אוטומציה: כבויה': 'Automation: off',
  'פלאש: דולק': 'Flash: on',
  'פלאש טאבלט': 'Tablet flash',
  'עצור השמעה': 'Stop playback',

  // Camera toolbar
  'שתי המצלמות': 'Both cameras',
  ספות: 'Sofas',
  מרחב: 'Room',
  'סימון AI': 'AI marks',
  'מצלמת ספות': 'Sofa camera',
  'מצלמת מרחב': 'Room camera',
  מקליט: 'Recording',
  מצלמה: 'Camera',
  הגדל: 'Enlarge',

  // Talk panel
  'משדר לטאבלט בלייב…': 'Speaking to the tablet live…',
  'החזק ודבר לכלבים': 'Hold and speak to the dogs',
  'שידור ישיר לרמקולים של הטאבלט': 'Live stream to the tablet speaker',
  עצור: 'Stop',
  רציף: 'Continuous',
  'שומע בית': 'Listening to home',
  'שמע בית': 'Listen to home',
  'שמע את המיקרופון של הטאבלט בבית': 'Listen to the tablet microphone at home',

  // Tabs
  קול: 'Voice',
  סרטונים: 'Videos',
  'ספות ופלאש': 'Sofas & flash',
  יומן: 'Log',

  // Recordings tab
  'רצף הקלטות קוליות אוטומטי לטאבלט': 'Automatic voice recording sequence for the tablet',
  'כשבויקה או אסמה עולים/מתקרבים לספות, הטאבלט משמיע את ההקלטות בפול ווליום לפי הסדר בלולאה עד שהם יורדים.':
    'When Boyka or Esmeh gets on or near the sofas, the tablet plays the recordings at full volume, in order and in a loop, until they get down.',
  'מה יושמע כשבויקה נכנס לפריים?': 'What plays when Boyka enters the frame?',
  כבוי: 'Off',
  'פעם אחת': 'Once',
  'כמה ברצף': 'A few in a row',
  'לופ עד שיוצא': 'Loop until they leave',
  'איזו הקלטה תושמע ראשונה?': 'Which recording plays first?',
  'לפי הסדר ברשימה': 'In list order',
  'כמה הקלטות ברצף?': 'How many recordings in a row?',
  'מתי זה מופעל?': 'When does it trigger?',
  'באזור הספות': 'In the sofa zone',
  'בכל הפריים': 'In the whole frame',
  'שם ההקלטה (למשל: בויקה רד מהספה!)': 'Recording name (e.g. Boyka, get off the sofa!)',
  'עצור ושמור': 'Stop and save',
  'הקלט קול': 'Record voice',
  'או העלה קובץ שמע (MP3 / WAV / M4A)': 'Or upload an audio file (MP3 / WAV / M4A)',
  'מתנגן עכשיו בטאבלט!': 'Playing on the tablet now!',
  'נגן עכשיו בטאבלט לבדיקה': 'Play on the tablet now to test',
  'מחק הקלטה': 'Delete recording',
  'בויקה! אסמה! רדו מהספה!': 'Boyka! Esmeh! Get off the sofa!',
  'הקלטה קולית': 'Voice recording',

  // Clips tab
  'הקלטות תנועה דחוסות (Google Drive)': 'Compressed motion clips (Google Drive)',
  'רענן רשימה': 'Refresh list',
  'סנכרון Google Drive פעיל': 'Google Drive sync is active',
  'שמירה מקומית באסוס (Drive ממתין לחיבור)': 'Saved locally on the Asus (Drive waiting for connection)',
  'פתח תיקיית ההקלטות ב-Google Drive': 'Open the recordings folder in Google Drive',
  'אין עדיין הקלטות תנועה — בכל פעם שתהיה תזוזה יישמר כאן סרטון MP4 דחוס ויעלה ל-Drive.':
    'No motion clips yet — whenever there is movement, a compressed MP4 clip is saved here and uploaded to Drive.',
  'תנועה בספות': 'movement on the sofas',
  'תנועה בחדר': 'movement in the room',
  'ב-Google Drive': 'in Google Drive',
  מקומי: 'local',
  'צפה בסרטון': 'Watch clip',
  'העלה ל-Google Drive': 'Upload to Google Drive',
  הורד: 'Download',
  'מחק סרטון': 'Delete clip',

  // Zones tab
  'אזור הספות, פלאש בחושך והקלטות תנועה': 'Sofa zone, flash in the dark and motion clips',
  'איזו מצלמה צופה על הספות?': 'Which camera watches the sofas?',
  'טאבלט = ספות (+ פלאש!)': 'Tablet = sofas (+ flash!)',
  'GoPro 8 = ספות': 'GoPro 8 = sofas',
  '🔦 פלאש אוטומטי בטאבלט לצילום בחושך': '🔦 Automatic tablet flash for recording in the dark',
  'הדלק פלאש אוטומטית כשבויקה או אסמה זזים באזור הספות':
    'Turn the flash on automatically when Boyka or Esmeh moves in the sofa zone',
  'אם לטאבלט אין פלאש LED אחורי — האר את המסך בלבן מלא':
    'If the tablet has no rear LED flash — light the screen full white',
  '🎥 הקלטת תנועה דחוסה + Google Drive': '🎥 Compressed motion recording + Google Drive',
  'הקלט וידאו דחוס אוטומטית בכל זיהוי תזוזה': 'Record compressed video automatically on every motion',
  'העלה אוטומטית כל הקלטה לתיקיית Google Drive': 'Upload every clip to the Google Drive folder automatically',
  '🤖 כוונון AI לבויקה ואסמה': '🤖 AI tuning for Boyka and Esmeh',
  'אל תפעיל הקלטות/פלאש כשאביב או יולי מופיעים בחדר':
    'Do not turn on clips or flash when Aviv or Yuli is in the room',
  'מצב וויפט מכורבל (זיהוי משופר כשבויקה מתכדרר על הספה)':
    'Curled whippet mode (better detection when Boyka curls up on the sofa)',
  'משך השארת הפלאש דולק': 'How long the flash stays on',
  'רגישות תנועה (נמוך = רגיש יותר)': 'Motion sensitivity (lower = more sensitive)',
  'סף ביטחון AI': 'AI confidence threshold',

  // Events tab
  'יומן אירועי ספה — בויקה ואסמה': 'Sofa event log — Boyka and Esmeh',
  נקה: 'Clear',
  'אין אירועים עדיין — בויקה ואסמה מתנהגים יפה 🐾':
    'No events yet — Boyka and Esmeh are behaving well 🐾',
  'צילום אירוע': 'Event snapshot',

  // Units and short labels
  'השהייה בין הקלטה להקלטה ברצף': 'Pause between recordings',
  'הגברת ווליום רמקול טאבלט': 'Tablet speaker volume boost',

  // Errors
  'לא ניתן להתחבר למוח על המחשב (אסוס). ודא שהתוכנה רצה במחשב.':
    'Cannot connect to the brain on the PC (Asus). Make sure the program is running.',
  'אין חיבור למוח כרגע': 'No connection to the brain right now',
  'גישה למיקרופון נחסמה': 'Microphone access blocked',
  'לא ניתן להקליט קול מהטלפון': 'Cannot record audio from the phone',
  'אין מצלמה מחוברת כרגע': 'No camera is connected right now',
  'פתח את הקישור בטאבלט ולחץ "הפעל טאבלט"': 'Open the link on the tablet and tap "Start tablet"',
  'אין חיבור למוח — המצלמה לא מגיעה לטלפונים': 'No connection to the brain — the camera does not reach phones',
  'הטאבלט לא מחובר למוח — הדיבור לא יישמע שם':
    'The tablet is not connected to the brain — your voice will not be heard there',
  'אפשר התראות בדפדפן': 'Allow browser notifications',
  'נסה עכשיו': 'Try now',
  'עצור ניסיון': 'Stop test',
  'בודק… (לופ נעצר לבד אחרי 10 שניות)': 'Testing… (loop stops by itself after 10 seconds)',
  'מפעיל ניסיון בטאבלט לפי המצב שנבחר (בלופ נעצר אוטומטית אחרי 10 שניות)':
    'Runs a test on the tablet in the chosen mode (loop stops automatically after 10 seconds)',

  // Automation panel
  'ניהול מכשירים מאושרים ואבטחה': 'Approved devices and security',
  'הגדרות אוטומציה: השמעה אוטומטית בכניסה לאזור הירוק': 'Voice automation and Boyka detection',
  'האוטומציה כבויה — הדלק את המתג הראשי כדי שהקלטות יושמעו אוטומטית.':
    'Automation is off — turn on the main switch so recordings play automatically.',
  'מצב ההשמעה מוגדר כ״כבוי״ — בחר ״פעם אחת״, ״כמה ברצף״ או ״לופ עד שיוצא״.':
    'Playback mode is off — choose once, a few in a row or loop.',
  'זוהה אדם בחדר ולכן ההשמעה האוטומטית מושהית כרגע (אפשר לבטל למטה לצורך בדיקה).':
    'A person is in the room, so automatic playback is paused.',
  'דיבור ישיר פעיל כרגע — ההשמעה האוטומטית מושהית.':
    'Live talk is active — automatic playback is paused.',
  'אין אף הקלטה מסומנת כפעילה (V) — סמן לפחות הקלטה אחת.':
    'No recording is enabled — mark at least one recording.',
  'הטאבלט לא מחובר למוח כרגע — פתח את מסך הטאבלט ולחץ ״הפעל טאבלט״ כדי שיישמע קול.':
    'The tablet is not connected — open the tablet screen and tap Start tablet so sound can play.',
  'הניסיון נעצר.': 'Test stopped.',
  'הניסיון נשלח לטאבלט! (במצב לופ נעצר אוטומטית אחרי 10 שניות).':
    'Test sent to the tablet (in loop mode it stops automatically after 10 seconds).',
  'הטאבלט לא מחובר כרגע — חבר את הטאבלט כדי לשמוע.':
    'The tablet is not connected: connect the tablet to hear the sound.',
  'האוטומציה לא הופעלה.': 'The automation did not trigger.',
  'הטריגר האוטומטי עבד': 'The trigger worked',
  'אבל הטאבלט לא מחובר לרמקול כרגע.': 'but the tablet is not connected to the speaker right now.',
  'עובד! סימולציית כניסה לאזור הירוק הפעילה אוטומטית את': 'It works! Green zone simulation automatically played',
  'בטאבלט!': 'on the tablet!',
  'נוספו': 'Boyka photos added to the visual profile.',
  'תמונות של בויקה לפרופיל הזיהוי! הזיהוי עודכן מיידית.': '',
  'הפריים הנוכחי נשמר כתמונת אימון לבויקה!': 'Current frame saved as a training photo for Boyka!',
  'שגיאת שמע בטאבלט:': 'Audio error on the tablet: ',
  'הפעלה אוטומטית אחרונה:': 'Last automatic trigger: ',
  '1. מתי ההקלטה תופעל אוטומטית?': '1. When does the recording trigger automatically?',
  '🟢 שבויקה נכנס לאזור הירוק (ספות)': '🟢 When Boyka enters the green zone (sofas)',
  '📷 בכל מקום בפריים': '📷 Anywhere in the frame',
  '2. איך יושמע כשבויקה נכנס לטווח?': '2. How does it play when Boyka enters the zone?',
  'לופ עד שיוצא ': 'Loop until they leave ',
  '3. איזו הקלטה תושמע ראשונה?': '3. Which recording plays first?',
  'לפי הסדר ברשימה ': 'In list order ',
  '(כבויה — תופעל בבחירה)': '(disabled)',
  'כמה הקלטות יושמעו ברצף?': 'How many recordings play in a row?',
  'בדוק טריגר אזור ירוק (אוטומציה מלאה)': 'Test green zone trigger (full automation)',
  'זמן אישור לפני השמעה (מהיר יותר = מגיב מיד)': 'Confirmation time before playback (faster = reacts sooner)',
  'זמן שקט אחרי ירידה מהספה עד עצירה': 'Quiet time after leaving the sofa before stopping',
  'השהייה בין הקלטה להקלטה': 'Pause between recordings',
  'התראת בכי או רעש חזק מהמיקרופון של הטאבלט': 'Crying or loud noise alert from the tablet microphone',
  'שלח התראה לטלפונים כשנשמע בכי או רעש חזק': 'Send an alert to phones when crying or loud noise is heard',
  'רגישות נמוכה': 'Low',
  'רגישות בינונית': 'Medium',
  'רגישות גבוהה': 'High',
  'מנגנון זיהוי משופר לבויקה (וויפט מנומר)': 'Improved Boyka detection (brindle whippet)',
  'פרופיל חזותי מכויל לבויקה (פרווה לבנה-מנומרת) + זום אוטומטי על האזור הירוק':
    'Calibrated visual profile for Boyka + automatic zoom on the green zone',
  'מצב וויפט מכורבל/מנומר (מזהה גם כשבויקה מתכדרר או מצולם מהצד)':
    'Curled / brindle whippet mode (also detects Boyka curled up or from the side)',
  'השהה אוטומציה כשיש אדם בחדר (כבה זמנית אם אתה עומד ליד בויקה בזמן בדיקה!)':
    'Pause automation when a person is in the room',
  'סף ביטחון AI (נמוך יותר = מזהה את בויקה בקלות יותר)': 'AI confidence threshold (lower = detects Boyka more easily)',
  'פרופיל בויקה מכויל (כיול בסיס מתמונות בויקה +': 'Boyka profile active (base calibration +',
  'תמונות נוספות)': 'added photos)',
  'העלה תמונות של בויקה (מגוגל פוטוס / גלריה)': 'Upload Boyka photos (Google Photos / gallery)',
  'שמור פריים חי כאימון': 'Save live frame as training',
  'מחק תמונה': 'Delete photo',

  // Device manager
  רענן: 'Refresh',
  התנתק: 'Log out',
  'צור קישור הזמנה חד-פעמי לכל טלפון או טאבלט. ניתן לבטל מכשיר בודד בכל רגע בלי לנתק את שאר המכשירים.':
    'Create a one-time invite link for each phone or tablet. You can revoke any single device at any time without disconnecting the others.',
  'שם המכשיר (למשל: אייפון אביב / סמסונג יולי)': 'Device name (e.g. Aviv iPhone / Yuli Samsung)',
  'צור קישור הזמנה חד-פעמי (תוקף 24 שעות)': 'Create one-time invite link (valid 24 hours)',
  'קישור הזמנה חד-פעמי מוכן:': 'One-time invite link is ready:',
  'העתק קישור הזמנה': 'Copy invite link',
  'מכשיר נוכחי': 'This device',
  בוטל: 'Revoked',
  'פעיל מאז': 'Active since',
  'בטל גישה למכשיר זה': 'Revoke this device',
  בטל: 'Revoke',
  מבוטל: 'Revoked',
  'הסתר יומן כניסות': 'Hide login log',
  'הצג יומן כניסות': 'Show login log',

  // Sofa zone editor
  'ספה ראשית': 'Main sofa',
  'הוסף ספה': 'Add sofa',
  'גרור את הנקודות הירוקות על גבולות הספה, או לחץ על התמונה כדי להוסיף פינות חדשות.':
    'Drag the green points to the sofa edges, or tap the image to add new corners.',
  'תצוגת מצלמת הספות': 'Sofa camera view',
  'טווח התקרבות לספות (שוליים סביב הספה):': 'Approach range around the sofas:',
  '0% = רק כשבויקה ממש על הספה • 8%–15% = מזהה גם כשהוא מתקרב ומתכונן לקפוץ':
    '0% = only when Boyka is on the sofa • 8%–15% = also detects when he approaches',
  'נקה נקודות': 'Clear points',
  'מחק ספה זו': 'Delete this sofa',
  'נשמר במוח!': 'Saved!',
  'שומר…': 'Saving…',
  'שמור אזור ספות *': 'Save sofa zone *',
  'שמור אזור ספות': 'Save sofa zone',

  // PC dashboard
  'מרכז הבקרה המקומי (מחשב אסוס)': 'Local control center (Asus PC)',
  'מנוע AI': 'AI engine',
  'צופים מחוברים': 'Connected viewers',
  'הגנת ספות פעילה': 'Sofa protection on',
  'הגנת ספות כבויה': 'Sofa protection off',
  'שידור חי משתי המצלמות': 'Live feed from both cameras',
  'רענן זרם מצלמה': 'Refresh camera stream',
  '🚨 בויקה באזור הספות!': '🚨 Boyka is in the sofa zone!',
  '🐾 בויקה זוהה (מחוץ לספה)': '🐾 Boyka detected (off the sofa)',
  'סורק את הספות…': 'Scanning the sofas…',
  'מצלמת טאבלט': 'Tablet camera',
  'ממתין לשידור מהטאבלט': 'Waiting for the tablet stream',
  'פתח את הקישור בטאבלט ולחץ "הפעל טאבלט" — השידור יופיע כאן אוטומטית':
    'Open the link on the tablet and tap "Start tablet" — the stream will appear here automatically',
  'ספות + AI': 'Sofas + AI',
  'ממתין לוידאו': 'Waiting for video',
  'רמקול מחובר': 'Speaker connected',
  'רמקול מנותק': 'Speaker disconnected',
  'GoPro / מצלמת מרחב': 'GoPro / room camera',
  'מצלמת המרחב (GoPro או מצלמת USB)': 'Room camera (GoPro or USB camera)',
  'המצלמה הזו היא המצלמה השנייה. אם אין מצלמה מחוברת, כבה אותה כאן — אחרת היא תציג את המצלמה המובנית של המחשב כאילו הייתה GoPro.':
    'This camera is the second camera. If no camera is connected, turn it off here — otherwise it shows the built-in laptop camera as if it were a GoPro.',
  'סטטוס נוכחי:': 'Current status:',
  'חיבור GoPro:': 'GoPro connection:',
  'דגמי HERO8+ מתחברים ב-USB-C עם GoPro Webcam. לדגמי GoPro ותיקים עם Mini-USB / Micro-USB (USB-B) יש לחבר דרך מתאם HDMI-ל-USB (Capture Card) או להזין את זרם ה-Wi-Fi (udp://@:8554) למטה.':
    'HERO8+ models connect by USB-C with GoPro Webcam. Older GoPro models with Mini-USB / Micro-USB (USB-B) need an HDMI-to-USB capture card, or enter the Wi-Fi stream (udp://@:8554) below.',
  'סורק מצלמות USB…': 'Scanning USB cameras…',
  'סרוק מצלמות USB / GoPro': 'Scan USB / GoPro cameras',
  'חבר GoPro USB API ישיר': 'Connect GoPro USB API direct',
  'כבה מצלמת מרחב (טאבלט בלבד)': 'Turn off room camera (tablet only)',
  'בחר מצלמה שזוהתה:': 'Choose a detected camera:',
  'או הזן כתובת זרם מותאמת (Wi-Fi UDP / RTSP):': 'Or enter a custom stream URL (Wi-Fi UDP / RTSP):',
  'udp://@:8554 או 0 או 1': 'udp://@:8554 or 0 or 1',
  חבר: 'Connect',
  'סימון אזור הספות והטווח': 'Mark the sofa zone and margin',
  'מנהרת Cloudflare קבועה פעילה:': 'Permanent Cloudflare tunnel active:',
  'השרת מאזין כרגע רק ל-': 'The server is listening only on ',
  ' (אבטחה מלאה). לגישה מרחוק ב-HTTPS דרך מנהרה קבועה + Cloudflare Access, שמור את הטוקן ב-':
    ' (full security). For remote HTTPS access through a permanent tunnel + Cloudflare Access, save the token in ',
  ' לפי ההוראות ב-': ' as described in ',
  'חיבור מהיר של הטאבלט והטלפונים של אביב ויולי (QR)': 'Quick connect for the tablet and Aviv and Yuli phones (QR)',
  '1. טאבלט בבית (מצלמה + רמקול)': '1. Tablet at home (camera + speaker)',
  '2. הטלפון של אביב': '2. Aviv phone',
  '3. הטלפון של יולי': '3. Yuli phone',
  'QR טאבלט': 'Tablet QR',
  'QR אביב': 'Aviv QR',
  'QR יולי': 'Yuli QR',
  'העתק קישור לטאבלט': 'Copy tablet link',
  'העתק קישור לאביב': 'Copy Aviv link',
  'העתק קישור ליולי': 'Copy Yuli link',

  // Tablet screen
  'מוכן — לחץ להפעלת מצלמה, פלאש ורמקול בפול ווליום':
    'Ready — tap to start camera, flash and speaker at full volume',
  'מפעיל מצלמה, פלאש, מיקרופון ורמקול בפול ווליום…':
    'Starting camera, flash, microphone and speaker at full volume…',
  'מחובר למוח באסוס — משדר מצלמה, פלאש אוטומטי ורמקול בפול ווליום':
    'Connected to the brain on the Asus — streaming camera, automatic flash and speaker at full volume',
  'אין חיבור למוח': 'No connection to the brain',
  'אין חיבור למוח — מנסה שוב בכתובת': 'No connection to the brain — retrying at',
  'המצלמה לא נטענה בדף': 'The camera did not load on the page',
  'המצלמה לא נותנת תמונה — מנסה שוב': 'The camera gives no picture — retrying',
  'הרשת איטית — שולח פחות תמונות': 'Slow network — sending fewer frames',
  'שולח תמונות': 'Sending frames',
  'הדפדפן חסם את המצלמה. פתח בכרום או באפליקציה את התפריט ⋮ ← הגדרות אתר ← הרשאות ← מצלמה ← אפשר, ואז לחץ שוב על הכפתור.':
    'The browser blocked the camera. In Chrome or the app open the menu ⋮ ← Site settings ← Permissions ← Camera ← Allow, then tap the button again.',
  'המצלמה תפוסה על ידי חלון או אפליקציה אחרת. סגור לגמרי כל לשונית של Esmeh בכרום (וגם את האפליקציה הפתוחה ברקע), ואז לחץ שוב על הכפתור.':
    'The camera is in use by another window or app. Close all Esmeh tabs in Chrome (and the app in the background), then tap the button again.',
  'לא נמצאה מצלמה בטאבלט הזה.': 'No camera was found on this tablet.',
  'לא ניתן להפעיל את מצלמת הטאבלט': 'Cannot start the tablet camera',
  'המיקרופון חסום בטאבלט — אשר הרשאת מיקרופון לאתר בדפדפן (⋮ ← הגדרות אתר ← הרשאות ← מיקרופון) ואז לחץ שוב על הפעל טאבלט':
    'The microphone is blocked on the tablet — allow the microphone in the browser (⋮ ← Site settings ← Permissions ← Microphone), then tap Start tablet again',
  'המיקרופון בטאבלט לא זמין — שמע הבית והתראות הקול לא יעבדו':
    'The tablet microphone is not available — listening to home and sound alerts will not work',
  'הטאבלט לא הצליח לפענח את קובץ השמע': 'The tablet could not decode the audio file',
  'הדפדפן חסם ניגון אוטומטי — גע במסך הטאבלט פעם אחת כדי לאפשר קול':
    'The browser blocked autoplay — tap the tablet screen once to allow sound',
  'הקלטה': 'Recording',
  'תאורת פלאש פעילה לצילום בחושך': '🔦 Flash light is on for recording in the dark',
  'כבה פלאש': 'Turn off flash',
  'טאבלט מחובר למוח באסוס • רמקול + פלאש אוטומטי מוכנים': 'Tablet connected to the brain on Asus • speaker + automatic flash ready',
  '🔦 פלאש דולק (זוהה תנועה בספות)': '🔦 Flash is on (motion on the sofas)',
  'משמיע לבויקה/אסמה:': 'Playing for Boyka/Esmeh:',
  'מדבר/ת עכשיו בלייב…': 'is speaking live…',
  'גע בכל מקום במסך להארה': 'Tap anywhere on the screen to light up',
  'טאבלט — מצלמה, פלאש ורמקול': 'Tablet — camera, flash and speaker',
  'מחובר למוח במחשב אסוס': 'Connected to the brain on the Asus PC',
  'הפעלת עמדת הטאבלט (מצלמה + פלאש + רמקול)': 'Start the tablet station (camera + flash + speaker)',
  'העלה את עוצמת המדיה בטאבלט ל-100% (פול ווליום) ולחץ למטה. כשהמוח מזהה תנועה של בויקה או אסמה בספות בחושך, הטאבלט ידליק אוטומטית את הפלאש (או תאורת מסך חזקה אם אין פלאש אחורי)!':
    'Turn the tablet media volume to 100% and tap below. When the brain detects Boyka or Esmeh moving on the sofas in the dark, the tablet turns on the flash automatically (or a strong screen light if there is no rear flash).',
  'משדר למוח באסוס': 'Streaming to the brain on Asus',
  'נשלחו': 'sent',
  'המוח קיבל': 'brain received',
  '🔦 פלאש LED זמין': '🔦 LED flash available',
  '🎤 מיקרופון פועל': '🎤 Microphone active',
  '🔦 פלאש דולק!': '🔦 Flash is on!',
  'מסך ער': 'Screen awake',
  'מדבר/ת בלייב מהטלפון…': 'is speaking live from the phone…',
  '🔊 משמיע בפול ווליום:': '🔊 Playing at full volume:',
  'מצלמה אחורית': 'Rear camera',
  'מצלמה קדמית': 'Front camera',
  'בדוק פלאש': 'Test flash',
  'בדוק קול': 'Test sound',
  'מסך כהה': 'Dim screen',

  // Home and start screens
  'Esmeh — בויקה 🐾': 'Esmeh — Boyka 🐾',
  'שתי מצלמות (GoPro 8 + טאבלט), זיהוי ספות AI ודיבור בלייב':
    'Two cameras (GoPro 8 + tablet), AI sofa detection and live talk',
  '📱 האפליקציה מותקנת במכשיר הזה': '📱 The app is installed on this device',
  'בחר אם זה הטאבלט או הטלפון — הבחירה נשמרת לפתיחה הבאה':
    'Choose if this is the tablet or the phone — the choice is saved for next launch',
  'בחר את המכשיר הזה': 'Choose this device',
  '✅ מחובר ישירות למוח במחשב האסוס': '✅ Connected directly to the brain on the Asus PC',
  '🧠 מצב מוח מקומי (מחשב אסוס + GoPro 8 + טאבלט)': '🧠 Local brain mode (Asus PC + GoPro 8 + tablet)',
  'בחר מכשיר לכניסה מהירה': 'Choose a device for quick access',
  'כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS מה-QR)': 'Brain address from the PC (Asus — HTTPS address from the QR)',
  'מי צופה מהטלפון?': 'Who is watching from the phone?',
  אביב: 'Aviv',
  יולי: 'Yuli',
  'כניסה לטלפון של': 'Open the phone of',
  '(צפייה בשתי המצלמות + דיבור)': '(view both cameras + talk)',
  'טאבלט בבית': 'Tablet at home',
  'מצלמה + רמקול בפול ווליום': 'Camera + speaker at full volume',
  'מרכז בקרה (אסוס)': 'Control center (Asus)',
  'הגדרת GoPro, ספות ו-QR': 'GoPro, sofas and QR setup',
  'הסתר מצב ישיר בלי מחשב (טאבלט ↔ טלפון)': 'Hide direct mode without a PC (tablet ↔ phone)',
  'מצב ישיר בלי מחשב (טאבלט ↔ טלפון)': 'Direct mode without a PC (tablet ↔ phone)',
  'מצלמה + רמקול ישיר': 'Camera + direct speaker',
  'צפייה ישירה בטאבלט': 'Watch directly on the tablet',
  'קוד חדר פרטי': 'Private room code',
  'צור קוד חדר אקראי חדש': 'Create a new random room code',
  'צור קוד אקראי': 'Create random code',
  'קוד PIN פרטי (אופציונלי)': 'Private PIN (optional)',
  'הוסף קוד PIN': 'Add PIN code',
  'התחבר אוטומטית בפתיחה': 'Connect automatically on open',
  'הצהרת שימוש חוקי (חוק האזנת סתר וחוק הגנת הפרטיות):':
    'Legal use statement (Wiretap Law and Privacy Law):',
  'אני מצהיר/ה שהניטור מתבצע בביתי הפרטי לניטור חיית המחמד בלבד, ובידיעת כל בני הבית.':
    'I declare that monitoring takes place in my private home for my pet only, with the knowledge of everyone at home.',
  'יש לאשר את הצהרת הניטור החוקי (חוק האזנת סתר וחוק הגנת הפרטיות) לפני ההפעלה.':
    'You must accept the legal monitoring statement before starting.',
  'היכנס במצב ישיר': 'Enter direct mode',
  'הצג קוד QR': 'Show QR code',
  'מה המכשיר הזה?': 'What is this device?',
  'הבחירה נשמרת — בפתיחה הבאה האפליקציה תיכנס ישר למסך הנכון':
    'The choice is saved — next time the app opens the right screen directly',
  'כתובת המוח מהמחשב (אסוס — כתובת ה-HTTPS)': 'Brain address from the PC (Asus — HTTPS address)',
  'בחר את התפקיד של המכשיר': 'Choose the device role',
  'טאבלט בבית או טלפון לצפייה': 'Tablet at home or phone for watching',
  'מצלמה, פלאש ורמקול בפול ווליום': 'Camera, flash and speaker at full volume',
  'טלפון שלי': 'My phone',
  'צפייה במצלמות ודיבור בלייב': 'View cameras and talk live',
  'מסך הבית הרגיל': 'Normal home screen',

  // Language switcher
  שפה: 'Language',
  'בחר שפת ממשק': 'Choose interface language',
  עברית: 'Hebrew',
  אנגלית: 'English',
  ספרדית: 'Spanish',

  // QR modal
  'חיבור טלפון בקליק (QR)': 'One-tap phone connection (QR)',
  'סגור חלון QR': 'Close QR window',
  'סרוק מהאייפון או מהסמסונג עם המצלמה הרגילה — הטלפון ייכנס ישירות לשידור וישמור את החיבור אוטומטית.':
    'Scan from iPhone or Samsung with the normal camera — the phone opens the stream directly and saves the connection automatically.',
  'קוד QR לחיבור הטלפון': 'QR code to connect the phone',
  'טוען קוד…': 'Loading code…',
  'קוד חדר:': 'Room code:',
  '• PIN מופעל': '• PIN is on',
  'שלח לוואטסאפ / שתף קישור': 'Send to WhatsApp / share link',
  'הקישור הועתק!': 'Link copied!',
  'העתק קישור ישיר': 'Copy direct link',
  'קישור חיבור ישיר למצלמת הכלבה (Esmeh) — חדר': 'Direct link to the dog camera (Esmeh) — room',
  'Esmeh — מצלמת הכלבה': 'Esmeh — dog camera',

  // Privacy banner
  'הודעת פרטיות ואחסון מקומי': 'Privacy and local storage notice',
  'שקיפות פרטיות (תיקון 13 וחוק האזנת סתר):': 'Privacy transparency (Amendment 13 and Wiretap Law):',
  'ההגדרות (קוד חדר, PIN, העדפות שמע ונגישות) נשמרות מקומית בדפדפן. התראות דחיפה (ntfy) ורענון חירום נשלחים רק בהגדרתך.':
    'Settings (room code, PIN, audio and accessibility preferences) are saved locally in the browser. Push alerts (ntfy) and emergency refresh are sent only if you set them up.',
  'מדיניות פרטיות': 'Privacy policy',
  אישור: 'Accept',
  'אחסון חיוני בלבד': 'Essential storage only',

  // Accessibility widget
  'פתח תפריט נגישות (Alt+A)': 'Open accessibility menu (Alt+A)',
  נגישות: 'Accessibility',
  'תפריט נגישות · Esmeh': 'Accessibility menu · Esmeh',
  'ת״י 5568 ברמת AA · קיצור: Alt + A': 'SI 5568 level AA · shortcut: Alt + A',
  'סגור תפריט נגישות': 'Close accessibility menu',
  'גודל גופן': 'Font size',
  'הקטן גופן': 'Decrease font',
  'אפס גודל גופן': 'Reset font size',
  'הגדל גופן': 'Increase font',
  'ניגודיות גבוהה': 'High contrast',
  'גווני אפור': 'Grayscale',
  'הדגשת קישורים וכותרות': 'Highlight links and headings',
  'גופן קריא': 'Readable font',
  'עצירת הנפשות': 'Stop animations',
  'סמן מוגדל': 'Large cursor',
  'איפוס הגדרות נגישות': 'Reset accessibility settings',

  // Legal modal
  'הצהרת נגישות · ת״י 5568 (AA)': 'Accessibility statement · SI 5568 (AA)',
  'מדיניות פרטיות · תיקון 13 לחוק הגנת הפרטיות': 'Privacy policy · Amendment 13 of the Privacy Law',
  'תנאי שימוש וגילוי הקלטה וניטור בישראל': 'Terms of use and recording and monitoring notice in Israel',
  'סגור חלון': 'Close window',
  'ספה': 'Sofa',
  'טלפון חדש': 'New phone'
}

Object.assign(ES, ES_EXTRA)
Object.assign(EN, EN_EXTRA)

/** Event texts come from the local brain in Hebrew; swap the fixed parts. */
const EVENT_RULES_ES: [RegExp, string][] = [
  [/עלו\/התקרבו ל/g, 'subió o se acercó a '],
  [/מפעיל רצף הקלטות אוטומטי בטאבלט בפול ווליום/g, 'Activa las grabaciones en el tablet a volumen máximo'],
  [/ההשמעה האוטומטית נעצרה/g, 'El audio automático se detuvo'],
  [/הרמקול הושתק אוטומטית/g, 'El altavoz se silenció automáticamente'],
  [/סיבה: /g, 'Motivo: '],
  [/ההשמעה הופסקה \(/g, 'Audio detenido ('],
  [/נשמע בכי או יללה בבית/g, 'Se oye llanto o gemido en casa'],
  [/נשמע רעש חזק בבית/g, 'Se oye un ruido fuerte en casa'],
  [/זוהה צליל בכי\/מצוקה ממושך מהמיקרופון של הטאבלט/g, 'Se detectó un llanto o malestar prolongado en el micrófono del tablet'],
  [/זוהה רעש חזק וממושך מהמיקרופון של הטאבלט/g, 'Se detectó un ruido fuerte y prolongado en el micrófono del tablet'],
  [/עוצמה /g, 'Intensidad ']
]

const EVENT_RULES_EN: [RegExp, string][] = [
  [/עלו\/התקרבו ל/g, 'got on or came near the '],
  [/מפעיל רצף הקלטות אוטומטי בטאבלט בפול ווליום/g, 'Playing recordings on the tablet at full volume'],
  [/ההשמעה האוטומטית נעצרה/g, 'Automatic playback stopped'],
  [/הרמקול הושתק אוטומטית/g, 'The speaker was muted automatically'],
  [/סיבה: /g, 'Reason: '],
  [/ההשמעה הופסקה \(/g, 'Playback stopped ('],
  [/נשמע בכי או יללה בבית/g, 'Crying or whining is heard at home'],
  [/נשמע רעש חזק בבית/g, 'Loud noise is heard at home'],
  [/זוהה צליל בכי\/מצוקה ממושך מהמיקרופון של הטאבלט/g, 'Prolonged crying or distress sound detected by the tablet microphone'],
  [/זוהה רעש חזק וממושך מהמיקרופון של הטאבלט/g, 'Prolonged loud noise detected by the tablet microphone'],
  [/עוצמה /g, 'Level ']
]

export function makeEventT(lang: Lang) {
  return (text: string): string => {
    if (lang === 'he' || !text) return text
    const dict = lang === 'es' ? ES : EN
    const rules = lang === 'es' ? EVENT_RULES_ES : EVENT_RULES_EN
    let out = dict[text] ?? text
    for (const [from, to] of rules) out = out.replace(from, to)
    return out
  }
}

export function makeT(lang: Lang) {
  const dict = lang === 'es' ? ES : lang === 'en' ? EN : null
  return (he: string): string => (dict ? dict[he] ?? he : he)
}

/** Small helper for components that keep short inline translations. */
export function tri(lang: Lang, he: string, es: string, en: string): string {
  if (lang === 'es') return es
  if (lang === 'en') return en
  return he
}
