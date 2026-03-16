# Document Reminder Email Setup Script (PowerShell)
# This script helps you configure Gmail credentials for the document reminder system

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Document Reminder Email Setup" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "This script will help you configure Gmail credentials for sending reminder emails." -ForegroundColor Yellow
Write-Host ""

# Check if Firebase CLI is installed
try {
    $firebaseVersion = firebase --version 2>$null
    Write-Host "[OK] Firebase CLI is installed" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] Firebase CLI is not installed. Please install it first:" -ForegroundColor Red
    Write-Host "   npm install -g firebase-tools" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

# Prompt for Gmail email
$GMAIL_EMAIL = Read-Host "Enter your Gmail address (e.g., alerts@yourdomain.com)"

# Prompt for Gmail App Password
Write-Host ""
Write-Host "Note: You need a Gmail App Password (not your regular password)" -ForegroundColor Yellow
Write-Host "   To create one:" -ForegroundColor Yellow
Write-Host "   1. Go to https://myaccount.google.com/security" -ForegroundColor Yellow
Write-Host "   2. Enable 2-Step Verification if not already enabled" -ForegroundColor Yellow
Write-Host "   3. Go to 'App passwords' section" -ForegroundColor Yellow
Write-Host "   4. Generate a new app password for 'Mail'" -ForegroundColor Yellow
Write-Host "   5. Copy the 16-character password" -ForegroundColor Yellow
Write-Host ""

$GMAIL_PASSWORD = Read-Host "Enter your Gmail App Password (16 characters)" -AsSecureString
$GMAIL_PASSWORD_PLAIN = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($GMAIL_PASSWORD))
# Remove spaces if the user copied them directly
$GMAIL_PASSWORD_PLAIN = $GMAIL_PASSWORD_PLAIN -replace '\s',''

# Validate inputs
if ([string]::IsNullOrWhiteSpace($GMAIL_EMAIL) -or [string]::IsNullOrWhiteSpace($GMAIL_PASSWORD_PLAIN)) {
    Write-Host "[ERROR] Email or password cannot be empty" -ForegroundColor Red
    exit 1
}

# Set Firebase function config
Write-Host ""
Write-Host "Setting Firebase function configuration..." -ForegroundColor Cyan

try {
    firebase functions:config:set "gmail.email=$GMAIL_EMAIL" "gmail.password=$GMAIL_PASSWORD_PLAIN"
    
    Write-Host ""
    Write-Host "[OK] Gmail credentials configured successfully!" -ForegroundColor Green
    Write-Host ""
    
    Write-Host "Generating .runtimeconfig.json for local testing..." -ForegroundColor Cyan
    # Ensure functions directory exists
    if (!(Test-Path "functions")) {
        New-Item -ItemType Directory -Force -Path "functions" | Out-Null
    }
    
    cmd /c "firebase functions:config:get > functions/.runtimeconfig.json"
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] functions/.runtimeconfig.json created successfully" -ForegroundColor Green
    } else {
        Write-Host "[WARN] Failed to create .runtimeconfig.json (ignore if not testing locally)" -ForegroundColor Yellow
    }

    Write-Host ""
    Write-Host "Next steps:" -ForegroundColor Cyan
    Write-Host "1. Deploy the function: firebase deploy --only functions:checkDocumentReminders" -ForegroundColor Yellow
    Write-Host "2. Test the function manually or wait for the scheduled run" -ForegroundColor Yellow
    Write-Host "3. Check logs: firebase functions:log --only checkDocumentReminders" -ForegroundColor Yellow
    Write-Host ""
} catch {
    Write-Host ""
    Write-Host "[ERROR] Failed to set Firebase configuration" -ForegroundColor Red
    Write-Host "Please ensure you're logged in to Firebase: firebase login" -ForegroundColor Yellow
    exit 1
}

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Cyan
