$env:EMAIL_SMTP_HOST = "smtp.sendgrid.net"
$env:EMAIL_SMTP_PORT = "587"
$env:EMAIL_SMTP_USER = "apikey"
$env:EMAIL_SMTP_PASS = $env:SENDGRID_API_KEY  # set SENDGRID_API_KEY in your shell; never commit it
$env:EMAIL_FROM      = "danielba@elad.co.il"
$env:EMAIL_TO        = "danielbabo30@gmail.com"

node scripts/test-email.mjs
