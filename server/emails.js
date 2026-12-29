/* The emails the game sends. Nothing a player typed is ever put into them. */
const page = (title, intro, middle, end) => `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#1a1d42">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1a1d42">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;font-family:Arial,Helvetica,sans-serif;color:#f6efdf">
<tr><td style="padding-bottom:20px;font-family:Georgia,serif;font-size:30px;font-weight:bold;color:#fff6e2">Nomad's Run</td></tr>
<tr><td style="padding-bottom:8px;font-size:20px;font-weight:bold;color:#ffcf8f">${title}</td></tr>
<tr><td style="padding-bottom:20px;font-size:16px;line-height:24px">${intro}</td></tr>
${middle}
<tr><td style="font-size:14px;line-height:21px;color:#bdb6d8">${end}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

const codeBox = (code) =>
  `<tr><td align="center" style="padding:18px 8px;background:#272b5f;border-radius:6px;font-size:36px;line-height:40px;font-weight:bold;letter-spacing:8px;color:#fff6e2">${code}</td></tr>
<tr><td style="height:20px;font-size:1px;line-height:1px">&nbsp;</td></tr>`;

function withCode(code, title, intro, unasked = 'nothing will change') {
  const end = `The code works for one hour. If you did not ask for it, ignore this email and ${unasked}.`;
  return {
    subject: `${code} is your Nomad's Run code`,
    html: page(title, intro, codeBox(code), end),
    text: `Nomad's Run\n\n${intro}\n\n${code}\n\n${end}\n`
  };
}

export const confirmEmail = (code) => withCode(code, 'Confirm your email', 'Enter this code in the game to finish creating your account:');
export const resetEmail = (code) => withCode(code, 'Set a new password', 'Enter this code in the game to set a new password:');
export const deleteEmail = (code) =>
  withCode(
    code,
    'Delete your account',
    "Enter this code to delete your Nomad's Run account and everything saved with it. This can not be undone:",
    'your account stays as it is'
  );

export function existingEmail() {
  const title = 'You already have an account';
  const intro =
    'Someone tried to create an account with this email, but it already has one. If that was you, sign in, or use "Forgot password?" in the game.';
  const end = 'If it was not you, ignore this email. Your account is unchanged.';
  return {
    subject: "You already have a Nomad's Run account",
    html: page(title, intro, '', end),
    text: `Nomad's Run\n\n${intro}\n\n${end}\n`
  };
}
