# SendGrid Email Setup Script (PowerShell)
# This script helps you configure SendGrid API Key for the document reminder system

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "SendGrid Email Configuration Setup" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "This script will help you configure SendGrid for sending reminder emails." -ForegroundColor Yellow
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

# Prompt for SendGrid API Key
$SENDGRID_KEY = Read-Host "Enter your SendGrid API Key (starting with SG...)"
$SENDER_EMAIL = Read-Host "Enter your Verified Sender Email (the email you verified in SendGrid)"

# Validate inputs
if ([string]::IsNullOrWhiteSpace($SENDGRID_KEY) -or [string]::IsNullOrWhiteSpace($SENDER_EMAIL)) {
    Write-Host "[ERROR] API Key or Sender Email cannot be empty" -ForegroundColor Red
    exit 1
}

if (!$SENDGRID_KEY.StartsWith("SG.")) {
    Write-Host "[WARN] That doesn't look like a standard SendGrid API Key (usually starts with 'SG.'). Proceeding anyway..." -ForegroundColor Yellow
}

# Set Firebase function config
Write-Host ""
Write-Host "Setting Firebase function configuration..." -ForegroundColor Cyan

try {
    firebase functions:config:set "sendgrid.key=$SENDGRID_KEY" "sendgrid.sender=$SENDER_EMAIL"
    
    Write-Host ""
    Write-Host "[OK] SendGrid credentials configured successfully!" -ForegroundColor Green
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
    Write-Host "1. Deploy the updated functions: firebase deploy --only functions" -ForegroundColor Yellow
    Write-Host "2. Test the email system using the 'Trigger Real-Time Reminder' link or the test tool." -ForegroundColor Yellow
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
