/**
 * Spanish strings for the phone viewer (Yuli's interface).
 * Keys are the Hebrew UI strings. `tr()` returns the Spanish text,
 * or the Hebrew text when there is no translation.
 */
export const ES: Record<string, string> = {
  // Header
  'מסך ראשי': 'Pantalla principal',
  'בויקה ואסמה — ניטור חי': 'Boyka y Esmeh — monitoreo en vivo',
  'מחובר למוח באסוס': 'Conectado al cerebro en el Asus',
  'מתחבר…': 'Conectando…',
  'החלף שם משתמש (אביב / יולי)': 'Cambiar usuario (Aviv / Yuli)',
  מחובר: 'Conectado',
  ממתין: 'En espera',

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
  טאבלט: 'Tablet',
  מקליט: 'Grabando',
  'מצלמה': 'Cámara',
  הגדל: 'Ampliar',

  // Talk panel
  'משדר לטאבלט בלייב…': 'Hablando al tablet en vivo…',
  'החזק ודבר לכלבים': 'Mantén pulsado y habla a los perros',
  'שידור ישיר לרמקולים של הטאבלט': 'Envío directo al altavoz del tablet',
  עצור: 'Parar',
  רציף: 'Continuo',
  'שומע בית': 'Escuchando',
  'שמע בית': 'Escuchar casa',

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

  // Events tab
  'יומן אירועי ספה — בויקה ואסמה': 'Registro de eventos del sofá — Boyka y Esmeh',
  נקה: 'Limpiar',
  'אין אירועים עדיין — בויקה ואסמה מתנהגים יפה 🐾':
    'Sin eventos todavía — Boyka y Esmeh se portan bien 🐾',
  'צילום אירוע': 'Foto del evento',

  // Modals
  סגור: 'Cerrar',
  'סגור סרטון': 'Cerrar vídeo',
  'תמונה מוגדלת': 'Imagen ampliada',

  // Units and short labels
  'טלפון': 'Teléfono',
  'שניות': 'segundos',
  'השהייה בין הקלטה להקלטה ברצף': 'Pausa entre grabaciones',
  'הגברת ווליום רמקול טאבלט': 'Volumen del altavoz del tablet',
  'משך השארת הפלאש דולק': 'Duración del flash',
  'רגישות תנועה (נמוך = רגיש יותר)': 'Sensibilidad al movimiento (bajo = más sensible)',
  'סף ביטחון AI': 'Umbral de confianza IA',

  // Errors
  'לא ניתן להתחבר למוח על המחשב (אסוס). ודא שהתוכנה רצה במחשב.':
    'No se puede conectar con el cerebro en el PC (Asus). Comprueba que el programa está encendido.',
  'אין חיבור למוח כרגע': 'No hay conexión con el cerebro ahora',
  'גישה למיקרופון נחסמה': 'Acceso al micrófono bloqueado',
  'לא ניתן להקליט קול מהטלפון': 'No se puede grabar audio del teléfono',
  'לא מחובר': 'No conectada',
  'אין מצלמה מחוברת כרגע': 'No hay ninguna cámara conectada ahora',
  'פתח את הקישור בטאבלט ולחץ "הפעל טאבלט"': 'Abre el enlace en el tablet y pulsa "Iniciar tablet"',
  'אין חיבור למוח — המצלמה לא מגיעה לטלפונים': 'Sin conexión al cerebro — la cámara no llega a los teléfonos',
  'הטאבלט לא מחובר למוח — הדיבור לא יישמע שם':
    'El tablet no está conectado al cerebro — no se oirá tu voz allí',
  'נסה עכשיו': 'Probar ahora',
  'עצור ניסיון': 'Parar prueba',
  'בודק… (לופ נעצר לבד אחרי 10 שניות)': 'Probando… (el bucle se para solo tras 10 s)',
  'מפעיל ניסיון בטאבלט לפי המצב שנבחר (בלופ נעצר אוטומטית אחרי 10 שניות)':
    'Prueba en el tablet el modo elegido (en bucle se para automáticamente a los 10 segundos)'
}

export type Lang = 'he' | 'es'

/** Event texts come from the local brain in Hebrew; swap the fixed parts. */
const EVENT_RULES: [RegExp, string][] = [
  [/עלו\/התקרבו ל/g, 'subió o se acercó a '],
  [/מפעיל רצף הקלטות אוטומטי בטאבלט בפול ווליום/g, 'Activa las grabaciones en el tablet a volumen máximo'],
  [/ההשמעה האוטומטית נעצרה/g, 'El audio automático se detuvo'],
  [/הרמקול הושתק אוטומטית/g, 'El altavoz se silenció automáticamente'],
  [/סיבה: /g, 'Motivo: '],
  [/ההשמעה הופסקה \(/g, 'Audio detenido (']
]

export function makeEventT(lang: Lang) {
  return (text: string): string => {
    if (lang !== 'es' || !text) return text
    let out = ES[text] ?? text
    for (const [from, to] of EVENT_RULES) out = out.replace(from, to)
    return out
  }
}

export function makeT(lang: Lang) {
  return (he: string): string => (lang === 'es' ? ES[he] ?? he : he)
}
