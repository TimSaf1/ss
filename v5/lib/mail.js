import { get, set, uid } from './core'

const TTL = 10 * 60 * 1000
const code6 = () => String(Math.floor(100000 + Math.random() * 900000))

export function sendMail(to, kind, payload = {}) {
  const code = code6()
  const subject = { verify: 'Подтверждение почты REZONANS', reset: 'Сброс пароля REZONANS', age: 'Подтверждение изменения возраста' }[kind]
  const body = {
    verify: `Ваш код подтверждения: ${code}. Он действует 10 минут. Введите его на экране входа, чтобы завершить регистрацию.`,
    reset: `Код для сброса пароля: ${code}. Он действует 10 минут. Если вы не запрашивали сброс — просто игнорируйте письмо.`,
    age: `Код для изменения даты рождения: ${code}. Изменение возраста влияет на доступ к разделам сети.`
  }[kind]
  set(s => ({
    ...s,
    codes: [...s.codes.filter(c => !(c.email === to && c.kind === kind)), { email: to, kind, code, exp: Date.now() + TTL, used: false }],
    mail: [{ id: uid('ml'), to, kind, subject, body, code, at: Date.now(), read: false, payload }, ...s.mail].slice(0, 60)
  }))
  return code
}

export function checkCode(email, kind, code) {
  const c = get().codes.find(x => x.email === email && x.kind === kind && !x.used)
  if (!c) return 'Код не запрашивался. Отправьте письмо заново.'
  if (c.exp < Date.now()) return 'Срок кода истёк. Запросите новый.'
  if (c.code !== String(code).trim()) return 'Код не совпадает. Проверьте письмо.'
  set(s => ({ ...s, codes: s.codes.map(x => x === c ? { ...x, used: true } : x) }))
  return null
}

export const inbox = email => get().mail.filter(m => m.to === email)
export const allMail = () => get().mail
export function readMail(id) { set(s => ({ ...s, mail: s.mail.map(m => m.id === id ? { ...m, read: true } : m) })) }