import React, { useState, useRef, useEffect } from 'react';
import './UploadDocumentModal.css';
import { createWorker } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';
import OpenAI from 'openai';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, storage } from '../firebase';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

const UploadDocumentModal = ({ onClose, onUploadSuccess, initialDocType }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [docType, setDocType] = useState(initialDocType || 'PASSPORT');
  const [otherDocType, setOtherDocType] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [reminders, setReminders] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [processingFile, setProcessingFile] = useState(false);
  const [error, setError] = useState('');
  const uploadTaskRef = useRef(null);
  const [currentUploadData, setCurrentUploadData] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const successTimeoutRef = useRef(null);
  const lastExtractionId = useRef(0);

  const extractDatesFromText = (text, docType = 'PASSPORT') => {
    try {
      // Clean the text
      const cleanedText = text
        .replace(/[^\w\s\/\-:.,]/g, ' ') // Remove special characters except common ones
        .replace(/\s+/g, ' ') // Normalize whitespace
        .trim();

      // Month name mappings
      const monthNames = {
        'JAN': 1, 'FEB': 2, 'MAR': 3, 'APR': 4, 'MAY': 5, 'JUN': 6, 'JUL': 7, 'AUG': 8, 'SEP': 9, 'OCT': 10, 'NOV': 11, 'DEC': 12,
        'JANUARY': 1, 'FEBRUARY': 2, 'MARCH': 3, 'APRIL': 4, 'JUNE': 6, 'JULY': 7, 'AUGUST': 8, 'SEPTEMBER': 9, 'OCTOBER': 10, 'NOVEMBER': 11, 'DECEMBER': 12
      };

      // Regex patterns for different date formats
      const datePatterns = [
        // DDMMMYYYY (23JAN2024)
        /(\d{1,2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{4})/gi,
        // MMM DD YYYY (JAN 23 2024)
        /(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+(\d{1,2})\s*,?\s*(\d{4})/gi,
        // DD/MM/YYYY or DD-MM-YYYY
        /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/g,
        // YYYY/MM/DD or YYYY-MM-DD
        /(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/g,
        // DD Month YYYY (23 January 2024)
        /(\d{1,2})\s+(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\s+(\d{4})/gi
      ];

      const dates = [];
      const labeledDates = { start: null, expiry: null };

      // Document-specific date label patterns
      const docTypePatterns = {
        'PASSPORT': {
          start: /(?:issue\s*date|issued?\s*on|valid\s*from|start\s*date)[\s:]*([^\s,]+)/i,
          expiry: /(?:expir(?:y|ation)\s*date|valid\s*(?:to|until)|expires?\s*on|end\s*date)[\s:]*([^\s,]+)/i
        },
        'VISA': {
          start: /(?:issue\s*date|issued?\s*on|valid\s*from|start\s*date)[\s:]*([^\s,]+)/i,
          expiry: /(?:expir(?:y|ation)\s*date|valid\s*(?:to|until)|expires?\s*on|end\s*date)[\s:]*([^\s,]+)/i
        },
        'I_94': {
          start: /(?:admission\s*date|entry\s*date|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:departure\s*date|expiration|valid\s*to|end\s*date)[\s:]*([^\s,]+)/i
        },
        'I_20': {
          start: /(?:issue\s*date|program\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:program\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'OPT_I20': {
          start: /(?:opt\s*start|training\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:opt\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'STEM_OPT_I20': {
          start: /(?:stem\s*opt\s*start|training\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:stem\s*opt\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'EAD_OPT': {
          start: /(?:ead\s*start|employment\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:ead\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'EAD_STEM_OPT': {
          start: /(?:ead\s*stem\s*start|employment\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:ead\s*stem\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'I_797': {
          start: /(?:approval\s*date|start\s*date|valid\s*from|notice\s*date)[\s:]*([^\s,]+)/i,
          expiry: /(?:expiration|end\s*date|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'H1B_APPROVAL': {
          start: /(?:approval\s*date|h1b\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:h1b\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'L1_APPROVAL': {
          start: /(?:approval\s*date|l1\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:l1\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'O1_APPROVAL': {
          start: /(?:approval\s*date|o1\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:o1\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'GREEN_CARD': {
          start: /(?:approval\s*date|card\s*issue|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:expiration|end\s*date|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'CONDITIONAL_GREEN_CARD': {
          start: /(?:approval\s*date|conditional\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:conditional\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'ADVANCE_PAROLE': {
          start: /(?:parole\s*date|travel\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:parole\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'TPS_TRAVEL_AUTH': {
          start: /(?:authorization\s*date|tps\s*start|start\s*date|valid\s*from)[\s:]*([^\s,]+)/i,
          expiry: /(?:tps\s*end|end\s*date|expiration|valid\s*to)[\s:]*([^\s,]+)/i
        },
        'OTHERS': {
          start: /(?:start\s*date|issue\s*date|valid\s*from|begin\s*date)[\s:]*([^\s,]+)/i,
          expiry: /(?:end\s*date|expir(?:y|ation)|valid\s*to|expiration\s*date)[\s:]*([^\s,]+)/i
        }
      };

      // Look for document-specific labeled dates first
      const patterns = docTypePatterns[docType] || docTypePatterns['OTHERS'];
      const startDateMatch = cleanedText.match(patterns.start);
      if (startDateMatch) {
        const dateStr = startDateMatch[1];
        const parsedDate = parseDateString(dateStr, monthNames);
        if (parsedDate) labeledDates.start = parsedDate;
      }
      const expiryDateMatch = cleanedText.match(patterns.expiry);
      if (expiryDateMatch) {
        const dateStr = expiryDateMatch[1];
        const parsedDate = parseDateString(dateStr, monthNames);
        if (parsedDate) labeledDates.expiry = parsedDate;
      }

      // Fallback to general patterns if document-specific patterns didn't work
      if (!labeledDates.start) {
        const generalStartMatch = cleanedText.match(/(?:start\s*date|issue\s*date|issued?\s*on|valid\s*from)[\s:]*([^\s,]+)/i);
        if (generalStartMatch) {
          const dateStr = generalStartMatch[1];
          const parsedDate = parseDateString(dateStr, monthNames);
          if (parsedDate) labeledDates.start = parsedDate;
        }
      }
      if (!labeledDates.expiry) {
        const generalExpiryMatch = cleanedText.match(/(?:expir(?:y|ation)\s*date|end\s*date|valid\s*(?:to|until)|expires?\s*on)[\s:]*([^\s,]+)/i);
        if (generalExpiryMatch) {
          const dateStr = generalExpiryMatch[1];
          const parsedDate = parseDateString(dateStr, monthNames);
          if (parsedDate) labeledDates.expiry = parsedDate;
        }
      }

      // Extract all dates using patterns
      datePatterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(cleanedText)) !== null) {
          let day, month, year;
          if (match[2] && typeof match[2] === 'string' && match[2].length === 3) {
            // DDMMMYYYY format
            day = parseInt(match[1]);
            month = monthNames[match[2].toUpperCase()];
            year = parseInt(match[3]);
          } else if (match[1] && typeof match[1] === 'string' && match[1].length === 3) {
            // MMM DD YYYY format
            month = monthNames[match[1].toUpperCase()];
            day = parseInt(match[2]);
            year = parseInt(match[3]);
          } else if (match[1] && match[1].length === 4) {
            // YYYY/MM/DD format
            year = parseInt(match[1]);
            month = parseInt(match[2]);
            day = parseInt(match[3]);
          } else if (match[2] && typeof match[2] === 'string' && match[2].length > 3) {
            // DD Month YYYY format
            day = parseInt(match[1]);
            month = monthNames[match[2].toUpperCase()];
            year = parseInt(match[3]);
          } else {
            // DD/MM/YYYY format
            day = parseInt(match[1]);
            month = parseInt(match[2]);
            year = parseInt(match[3]);
          }

          // Validate date
          if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            const dateStr = `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
            dates.push({ date: new Date(dateStr), formatted: dateStr });
          }
        }
      });

      // If we have labeled dates, use them
      if (labeledDates.start && labeledDates.expiry) {
        console.log('Extracted labeled dates:', labeledDates);
        return { startDate: labeledDates.start, expiryDate: labeledDates.expiry };
      }

      // Filter out likely birth dates (dates too far in the past)
      const currentYear = new Date().getFullYear();
      const filteredDates = dates.filter(dateObj => {
        const year = dateObj.date.getFullYear();
        // Exclude dates that are more than 100 years old or more than 10 years in the past (likely birth dates)
        return year >= (currentYear - 10) && year <= (currentYear + 20);
      });

      // Also exclude dates that appear near birth-related keywords
      const birthKeywords = /\b(birth|born|dob|date of birth)\b/i;
      const finalDates = filteredDates.filter(dateObj => {
        const dateIndex = cleanedText.indexOf(dateObj.formatted.replace(/-/g, ''));
        if (dateIndex === -1) return true; // If we can't find the date string, include it
        // Check if birth keywords appear near this date (within 100 characters)
        const contextStart = Math.max(0, dateIndex - 100);
        const contextEnd = Math.min(cleanedText.length, dateIndex + dateObj.formatted.length + 100);
        const context = cleanedText.substring(contextStart, contextEnd);
        return !birthKeywords.test(context);
      });

      // Sort remaining dates chronologically
      finalDates.sort((a, b) => a.date - b.date);

      const startDate = finalDates.length > 0 ? finalDates[0].formatted : '';
      const expiryDate = finalDates.length > 1 ? finalDates[finalDates.length - 1].formatted : '';

      console.log('Extracted dates:', { startDate, expiryDate, allDates: dates });
      return { startDate, expiryDate };
    } catch (error) {
      console.error('Error extracting dates from text:', error);
      setError('Failed to extract dates from document. Please enter them manually.');
      return { startDate: '', expiryDate: '' };
    }
  };

  const parseDateString = (dateStr, monthNames) => {
    // Try different formats
    const patterns = [
      /(\d{1,2})(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)(\d{4})/i,
      /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/,
      /(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/
    ];
    for (const pattern of patterns) {
      const match = dateStr.match(pattern);
      if (match) {
        let day, month, year;
        if (match[2] && typeof match[2] === 'string' && match[2].length === 3) {
          day = parseInt(match[1]);
          month = monthNames[match[2].toUpperCase()];
          year = parseInt(match[3]);
        } else if (match[1].length === 4) {
          year = parseInt(match[1]);
          month = parseInt(match[2]);
          day = parseInt(match[3]);
        } else {
          day = parseInt(match[1]);
          month = parseInt(match[2]);
          year = parseInt(match[3]);
        }
        if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        }
      }
    }
    return null;
  };

  const extractTextFromPDFWithOCR = async (pdf) => {
    try {
      let fullText = '';
      const worker = await createWorker('eng');
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: context, viewport }).promise;
        const { data: { text } } = await worker.recognize(canvas);
        fullText += text + ' ';
      }
      await worker.terminate();
      return fullText.trim();
    } catch (error) {
      console.error('Error performing OCR on PDF:', error);
      return '';
    }
  };

  const extractTextFromPDF = async (file) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      for (let i = 1; i <= Math.min(pdf.numPages, 1); i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += pageText + ' ';
      }
      // If text is empty or very short, skip OCR here and let OpenAI Vision handle it
      console.log('PDF Text Extraction complete.');
      console.log('PDF Text Content:', fullText);
      return fullText.trim();
    } catch (error) {
      console.error('Error extracting text from PDF:', error);
      setError('Failed to extract text from PDF. Please enter dates manually.');
      return '';
    }
  };

  const getKeywordsForDocType = (docType) => {
    const keywords = {
      'PASSPORT': 'Date of Issue, Date of Expiry, Passport No, Nationality',
      'VISA': 'Issue Date, Expiry Date, Entries, Visa Type',
      'I_94': 'Admission Date, Admitted Until, Class of Admission',
      'I_20': 'Program Start Date, Program End Date, Form I-20',
      'OPT_I20': 'Employment Start Date, Employment End Date, OPT Recommended',
      'STEM_OPT_I20': 'Employment Start Date, Employment End Date, STEM OPT',
      'EAD_OPT': 'Card Valid From, Card Expires, Employment Authorization',
      'I_797': 'Notice Date, Valid From, Valid To, Case Number',
      'GREEN_CARD': 'Resident Since, Card Expires, Permanent Resident',
      'DRIVING-LICENCE': 'Issue Date, Expiry Date, License Number',
      'OTHERS': 'Valid From, Valid To, Expiration Date, Issue Date'
    };
    return keywords[docType] || keywords['OTHERS'];
  };

  const extractTextWithOpenAI = async (file, type = 'PASSPORT') => {
    try {
      // Initialize OpenAI client
      const openai = new OpenAI({
        apiKey: import.meta.env.VITE_OPENAI_API_KEY, // Make sure to set this environment variable
        dangerouslyAllowBrowser: true // Only for client-side usage
      });

      let imageData = '';
      let mimeType = '';
      let textContent = '';

      if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

        let fullText = '';
        const page = await pdf.getPage(1);
        const content = await page.getTextContent();
        fullText = content.items.map(item => item.str).join(' ');

        if (fullText.trim().length > 100) {
          textContent = fullText.trim();
          console.log('[AI] Using text extraction for PDF (Fast)');
        } else {
          // Fallback to image if no text (OCR needed)
          console.log('[AI] Using vision for PDF (Turbo OCR)');
          const viewport = page.getViewport({ scale: 1.3 }); // Reduced scale for speed
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          await page.render({ canvasContext: context, viewport }).promise;
          imageData = canvas.toDataURL('image/jpeg', 0.7); // Use JPEG/0.7 for faster upload
          mimeType = 'image/jpeg';
        }
      } else {
        const reader = new FileReader();
        imageData = await new Promise((resolve) => {
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
        mimeType = file.type;
      }

      const guidance = getDateGuidanceForDocType(type);
      const keywords = getKeywordsForDocType(type);
      const prompt = `You are a document extraction expert. 
Task: Extract the START/ISSUE date and the END/EXPIRY date from this ${type} document.

STRICT RULES:
1. IGNORE Date of Birth (DOB). If a date is near "Birth", "Born", or "DOB", it is NOT the start or expiry date.
2. For ${type}, ${guidance}.
3. Look for labels like: ${keywords}.
4. Most document dates are between 2010 and 2035.
5. Today's date is ${new Date().toISOString().split('T')[0]}.

Return ONLY this JSON format:
{"startDate": "YYYY-MM-DD", "expiryDate": "YYYY-MM-DD"}`;

      const messages = [
        {
          role: 'user',
          content: textContent
            ? `${prompt}\n\nDocument Text:\n${textContent}`
            : [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageData, detail: 'high' } }
            ]
        }
      ];

      console.log('[AI] Starting high-accuracy extraction...');
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages,
        max_tokens: 150,
        response_format: { type: "json_object" }
      });

      const parsed = JSON.parse(response.choices[0].message.content);
      console.log('[AI] Extracted dates:', parsed);
      return { text: '', startDate: parsed.startDate || '', expiryDate: parsed.expiryDate || '' };
    } catch (error) {
      console.error('Error with OpenAI API:', error);
      // Fallback to local OCR/text extraction if API fails
      console.log('Falling back to local text extraction...');
      const fallbackText = await readDocumentContent(file);
      if (fallbackText) {
        const dates = extractDatesFromText(fallbackText, docType);
        return { text: fallbackText, startDate: dates.startDate, expiryDate: dates.expiryDate };
      }
      return { text: '', startDate: '', expiryDate: '' };
    }
  };

  const getDateGuidanceForDocType = (docType) => {
    const guidance = {
      'PASSPORT': 'Start Date = Issue Date, Expiry Date = Expiration Date',
      'VISA': 'Start Date = Issue Date, Expiry Date = Expiration Date',
      'I_94': 'Start Date = Admission Date, Expiry Date = Departure Date',
      'I_20': 'Start Date = Program Start Date, Expiry Date = Program End Date',
      'OPT_I20': 'Start Date = OPT Start Date, Expiry Date = OPT End Date',
      'STEM_OPT_I20': 'Start Date = STEM OPT Start Date, Expiry Date = STEM OPT End Date',
      'EAD_OPT': 'Start Date = EAD Start Date, Expiry Date = EAD End Date',
      'EAD_STEM_OPT': 'Start Date = EAD Start Date, Expiry Date = EAD End Date',
      'I_797': 'Start Date = Approval Date, Expiry Date = Expiration Date',
      'H1B_APPROVAL': 'Start Date = Approval Date, Expiry Date = Expiration Date',
      'L1_APPROVAL': 'Start Date = Approval Date, Expiry Date = Expiration Date',
      'O1_APPROVAL': 'Start Date = Approval Date, Expiry Date = Expiration Date',
      'GREEN_CARD': 'Start Date = Approval Date, Expiry Date = Expiration Date',
      'CONDITIONAL_GREEN_CARD': 'Start Date = Conditional Approval Date, Expiry Date = Expiration Date',
      'ADVANCE_PAROLE': 'Start Date = Parole Date, Expiry Date = End Date',
      'TPS_TRAVEL_AUTH': 'Start Date = Authorization Date, Expiry Date = Expiration Date',
      'OTHERS': 'Start Date = Issue/Start Date, Expiry Date = Expiration/End Date'
    };
    return guidance[docType] || guidance['OTHERS'];
  };

  const readDocumentContent = async (file) => {
    const fileType = file.type;
    const fileName = file.name;
    console.log(`Reading content of ${fileName} (${fileType})`);

    if (fileType.startsWith('image/')) {
      try {
        const worker = await createWorker('eng');
        const { data: { text } } = await worker.recognize(file);
        await worker.terminate();
        console.log('OCR Text Content:', text);
        return text;
      } catch (error) {
        console.error('Error performing OCR on image:', error);
        setError('Failed to extract text from image. Please enter dates manually.');
        return '';
      }
    } else if (fileType === 'text/plain' || fileName.endsWith('.txt')) {
      try {
        const text = await file.text();
        console.log('Text Content:', text);
        return text;
      } catch (error) {
        console.error('Error reading text file:', error);
        setError('Failed to read text file. Please enter dates manually.');
        return '';
      }
    } else if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
      return await extractTextFromPDF(file);
    } else {
      console.log('Unsupported file type for content extraction. File details:', {
        name: fileName,
        size: file.size,
        type: fileType,
        lastModified: new Date(file.lastModified).toISOString()
      });
      setError('Unsupported file type. Only images, PDFs, and text files are supported for date extraction.');
      return '';
    }
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log('File selected:', {
      name: file.name,
      size: file.size,
      type: file.type,
      lastModified: new Date(file.lastModified).toISOString()
    });

    // Validate file size (10MB limit)
    const maxSize = 10 * 1024 * 1024; // 10MB in bytes
    if (file.size > maxSize) {
      setError(`File size (${(file.size / (1024 * 1024)).toFixed(2)}MB) exceeds the 10MB limit. Please choose a smaller file.`);
      return;
    }

    // Validate file format
    const allowedFormats = ['jpg', 'jpeg', 'png', 'pdf'];
    const fileExtension = file.name.toLowerCase().split('.').pop();
    const isValidFormat = allowedFormats.includes(fileExtension) || file.type.includes('image/') || file.type === 'application/pdf';
    if (!isValidFormat) {
      setError('Invalid file format. Only JPG, PNG, and PDF files are allowed.');
      return;
    }

    setSelectedFile(file);
    setError('');
    setCurrentUploadData(null);

    // 1. Kick off turbo background upload
    const startTurboUpload = async (f) => {
      try {
        const timestamp = Date.now();
        const storageFilePath = `documents/${auth.currentUser.uid}/${timestamp}_${f.name}`;
        const storageRef = ref(storage, storageFilePath);
        const snapshot = await uploadBytes(storageRef, f);
        const downloadURL = await getDownloadURL(snapshot.ref);
        const data = {
          downloadURL,
          storagePath: storageFilePath,
          name: f.name,
          size: f.size,
          type: f.type
        };
        setCurrentUploadData(data);
        return data;
      } catch (err) {
        console.error("Turbo upload error:", err);
        throw err;
      }
    };

    uploadTaskRef.current = startTurboUpload(file);
  };

  // Synchronized Extraction Effect (Turbo 3.0)
  useEffect(() => {
    const runExtraction = async (file, type, extractionId) => {
      if (!file) return;
      setProcessingFile(true);
      try {
        console.log(`[AI] Extraction #${extractionId} started for ${type}...`);
        const result = await extractTextWithOpenAI(file, type);

        // Only apply if this is still the active extraction
        if (extractionId === lastExtractionId.current && result) {
          if (result.startDate) setStartDate(result.startDate);
          if (result.expiryDate) setExpiryDate(result.expiryDate);
          console.log(`[AI] Extraction #${extractionId} applied successfully.`);
        }
      } catch (error) {
        console.error(`[AI] Extraction #${extractionId} error:`, error);
      } finally {
        if (extractionId === lastExtractionId.current) {
          setProcessingFile(false);
        }
      }
    };

    if (selectedFile && !uploading) {
      const currentId = ++lastExtractionId.current;
      runExtraction(selectedFile, docType, currentId);
    }
  }, [selectedFile, docType, uploading]);

  const handleReminderChange = (day) => {
    setReminders(prev =>
      prev.includes(day) ? prev.filter(r => r !== day) : [...prev, day]
    );
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file.');
      return;
    }

    const finalDocType = docType === 'OTHERS' ? otherDocType : docType;
    if (!finalDocType) {
      setError('Please specify document type.');
      return;
    }

    setUploading(true);
    setError('');

    try {
      // WAIT for background upload to complete (usually already done)
      const uploadData = await uploadTaskRef.current;

      const docData = {
        userId: auth.currentUser.uid,
        documentType: finalDocType,
        name: uploadData.name,
        type: finalDocType,
        size: uploadData.size,
        fileType: uploadData.type,
        fileURL: uploadData.downloadURL,
        downloadURL: uploadData.downloadURL,
        startDate: startDate || null,
        expiryDate: expiryDate || null,
        reminders: reminders,
        uploadedAt: serverTimestamp(),
        status: 'active',
        storagePath: uploadData.storagePath
      };

      // FAST SAVE: Don't await the server - let Firebase sync in background
      // This makes the UI feel instant (Latency Compensation)
      addDoc(collection(db, 'users', auth.currentUser.uid, 'documents'), docData)
        .catch(err => console.error("Async Save Error:", err));

      // Show Success state
      setUploading(false);
      setIsSaved(true);

      // Wait 1 second so user can see it worked
      successTimeoutRef.current = setTimeout(() => {
        if (onUploadSuccess) onUploadSuccess();
        else onClose();
      }, 1000);
    } catch (err) {
      console.error("Save error:", err);
      setError(`Failed to save: ${err.message}`);
      setUploading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (successTimeoutRef.current) clearTimeout(successTimeoutRef.current);
    };
  }, []);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Upload Document</h2>
            <p>Add a new document to your vault</p>
          </div>
          <button onClick={onClose} className="close-btn">&times;</button>
        </div>

        <div className="modal-body">
          <div className="section">
            <label className="label">Document Type</label>
            <select className="input" value={docType} onChange={(e) => setDocType(e.target.value)}>
              <option value="PASSPORT">PASSPORT</option>
              <option value="VISA">VISA</option>
              <option value="I_94">I_94</option>
              <option value="I_20">I_20</option>
              <option value="OPT_I20">OPT_I20</option>
              <option value="STEM_OPT_I20">STEM_OPT_I20</option>
              <option value="EAD_OPT">EAD_OPT</option>
              <option value="EAD_STEM_OPT">EAD_STEM_OPT</option>
              <option value="I_797">I_797</option>
              <option value="H1B_APPROVAL">H1B_APPROVAL</option>
              <option value="L1_APPROVAL">L1_APPROVAL</option>
              <option value="O1_APPROVAL">O1_APPROVAL</option>
              <option value="GREEN_CARD">GREEN_CARD</option>
              <option value="CONDITIONAL_GREEN_CARD">CONDITIONAL_GREEN_CARD</option>
              <option value="ADVANCE_PAROLE">ADVANCE_PAROLE</option>
              <option value="TPS_TRAVEL_AUTH">TPS_TRAVEL_AUTH</option>
              <option value="DRIVING-LICENCE">DRIVING-LICENCE</option>
              <option value="OTHERS">Others</option>
            </select>
            {docType === 'OTHERS' && (
              <input
                type="text"
                className="input"
                placeholder="Please specify"
                value={otherDocType}
                onChange={(e) => setOtherDocType(e.target.value)}
                style={{ marginTop: '10px' }}
              />
            )}
          </div>

          <div className="section">
            <label className="label">Document File</label>
            <div className="file-upload" onClick={() => document.getElementById('file-input-id').click()}>
              <input id="file-input-id" type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={handleFileSelect} style={{ display: 'none' }} />
              {selectedFile ? <span>{selectedFile.name}</span> : <span>+ Click to select a file</span>}
              <small>PDF, JPG, PNG up to 10MB</small>
            </div>
            {selectedFile && (
              <div style={{ marginTop: '10px' }}>
                {processingFile ? (
                  <p className="processing-message" style={{ color: '#007bff' }}>
                    ⚡ Turbo: Scanning & uploading...
                  </p>
                ) : currentUploadData ? (
                  <p className="processing-message" style={{ color: '#28a745' }}>
                    ✓ Ready to save
                  </p>
                ) : (
                  <p className="processing-message" style={{ color: '#f39c12' }}>
                    Finalizing secure upload...
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="section">
            <label className="label">Start Date</label>
            <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={processingFile} />
          </div>

          <div className="section">
            <label className="label">Expiry Date</label>
            <input className="input" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} disabled={uploading || processingFile} />
          </div>

          <div className="section">
            <label className="label">Set Reminder</label>
            <div className="reminder-buttons">
              {[1, 2, 3, 7, 15, 30].map(days => (
                <button key={days} className={`reminder-btn ${reminders.includes(days) ? 'selected' : ''}`} onClick={() => handleReminderChange(days)}>
                  {days} {days === 1 ? 'day' : 'days'}
                </button>
              ))}
            </div>
            <p className="green-text">We'll send you a notification so you never miss a renewal.</p>
          </div>

          {error && <p className="error-message" style={{ color: 'red', marginBottom: '10px' }}>{error}</p>}

          <div className="btn-row">
            {isSaved ? (
              <button className="upload-btn" style={{ background: '#22c55e', width: '100%' }} disabled>
                ✓ Saved Successfully!
              </button>
            ) : (
              <>
                <button className="cancel-btn" onClick={onClose} disabled={uploading}>Cancel</button>
                <button className="upload-btn" onClick={handleUpload} disabled={!selectedFile || uploading}>
                  {uploading ? 'Saving...' : 'Upload Document'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UploadDocumentModal;
