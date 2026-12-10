import bcrypt from 'bcryptjs';

if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
  throw new Error('Run npm run hash-password in an interactive terminal.');
}

const chunks = [];
process.stdout.write('Enter the new admin password (input hidden): ');
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.on('data', async (chunk) => {
  for (const byte of chunk) {
    if (byte === 3) {
      process.stdout.write('\nCancelled.\n');
      process.exit(1);
    }
    if (byte === 13 || byte === 10) {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      const password = Buffer.concat(chunks).toString('utf8');
      process.stdout.write('\n');
      if (password.length < 12) throw new Error('Use an admin password with at least 12 characters.');
      process.stdout.write(`${await bcrypt.hash(password, 12)}\n`);
      process.exit(0);
    }
    if (byte === 8 || byte === 127) {
      chunks.pop();
    } else {
      chunks.push(Buffer.from([byte]));
    }
  }
});
