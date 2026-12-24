// A mail server for tests: whatever is sent stays here.
import { createServer } from 'node:net'

/** Takes mails like a real one, and keeps them. */
export async function startMailbox(onMail = () => {}) {
  const mails = []
  const server = createServer((socket) => {
    let to = '', data = null, rest = ''
    socket.on('error', () => null)
    socket.write('220 test\r\n')
    socket.on('data', (chunk) => {
      rest += chunk.toString()
      for (let end = rest.indexOf('\r\n'); end >= 0; end = rest.indexOf('\r\n')) {
        const line = rest.slice(0, end)
        rest = rest.slice(end + 2)
        if (data !== null) {
          if (line === '.') {
            mails.push({ to, text: decode(data) })
            onMail(mails)
            data = null
            socket.write('250 ok\r\n')
          } else data += `${line}\n`
        } else if (/^RCPT TO:/i.test(line)) {
          to = /<(.*)>/.exec(line)[1]
          socket.write('250 ok\r\n')
        } else if (/^DATA/i.test(line)) {
          data = ''
          socket.write('354 go on\r\n')
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
        else socket.write('250 ok\r\n')
      }
    })
  })
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
  return { mails, url: `smtp://127.0.0.1:${server.address().port}`, stop: () => new Promise((done) => server.close(done)) }
}
/** Quoted-printable or base64, as the mail program likes. */
function decode(mail) {
  const [head = '', ...body] = mail.split('\n\n')
  const text = body.join('\n\n')
  if (/base64/i.test(head)) return `${head}\n\n${Buffer.from(text, 'base64').toString()}`
  const bytes = text.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
  return `${head}\n\n${/quoted-printable/i.test(head) ? Buffer.from(bytes, 'latin1').toString() : text}`
}
