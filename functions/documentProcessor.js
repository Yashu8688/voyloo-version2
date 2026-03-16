const functions = require("firebase-functions");
const admin = require("firebase-admin");
const axios = require("axios");
const mammoth = require("mammoth");
const pdfParse = require("pdf-parse");

// Get Perplexity API key
const getPplxKey = () => {
  const key = process.env.PPLX_API_KEY || functions.config().pplx?.key || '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';
  if (!key) {
    functions.logger.error('Perplexity API key missing. Set env var PPLX_API_KEY or functions config pplx.key');
  }
  return key;
};

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp();
}

// Get OpenAI API key
const getOpenAIKey = () => {
  // Try environment variable first (for local development)
  let key = process.env.OPENAI_API_KEY;

  // Try Firebase config (for deployed functions)
  if (!key) {
    try {
      key = functions.config().openai?.api_key;
    } catch (error) {
      // Firebase config might not be available locally
      functions.logger.warn('Firebase config not available, trying environment variable only');
    }
  }

  if (!key) {
    functions.logger.warn('OpenAI API key not configured - OCR functionality will be limited');
    return null;
  }
  return key;
};

// MIME type detection
const detectFileType = (mimeType, filename) => {
  const extension = filename?.toLowerCase().split('.').pop();

  if (mimeType?.includes('pdf') || extension === 'pdf') return 'pdf';
  if (mimeType?.includes('image/') || ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff'].includes(extension)) return 'image';
  if (mimeType?.includes('word') || ['doc', 'docx'].includes(extension)) return 'docx';
  if (mimeType?.includes('text') || extension === 'txt') return 'text';

  return 'unknown';
};

// Text extraction from different file types
const extractTextFromFile = async (base64Data, mimeType, filename) => {
  const fileType = detectFileType(mimeType, filename);

  switch (fileType) {
    case 'pdf':
      return await extractTextFromPDF(base64Data);
    case 'docx':
      return await extractTextFromDOCX(base64Data);
    case 'doc':
      return await extractTextFromDOC(base64Data);
    case 'image':
      return await extractTextFromImage(base64Data, mimeType);
    case 'text':
      return Buffer.from(base64Data, 'base64').toString('utf-8');
    case 'csv':
      return await extractTextFromCSV(base64Data);
    default:
      throw new Error(`Unsupported file type: ${fileType}`);
  }
};

// PDF text extraction with OCR fallback for image-based PDFs
const extractTextFromPDF = async (base64Data) => {
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    const data = await pdfParse(buffer);

    // Check if we got meaningful text
    const extractedText = data.text?.trim() || '';

    if (!extractedText || extractedText.length < 10) {
      functions.logger.warn('PDF appears to be image-based or contains minimal text, attempting OCR');

      // For image-based PDFs, try to extract text using OCR
      try {
        // Use OpenAI Vision API for OCR on the PDF (treat as image)
        const OPENAI_API_KEY = getOpenAIKey();

        if (!OPENAI_API_KEY) {
          functions.logger.warn('OpenAI API key not available for OCR, returning minimal extracted text');
          return extractedText; // Return whatever minimal text we have
        }

        const response = await axios.post(
          'https://api.openai.com/v1/chat/completions',
          {
            model: 'gpt-4-vision-preview',
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'This is a PDF document. Extract all visible text from all pages. Return only the extracted text content, maintaining the structure and formatting as much as possible. If there are multiple pages, separate them clearly.'
                  },
                  {
                    type: 'image_url',
                    image_url: {
                      url: `data:application/pdf;base64,${base64Data}`
                    }
                  }
                ]
              }
            ],
            max_tokens: 4000
          },
          {
            headers: {
              'Authorization': `Bearer ${OPENAI_API_KEY}`,
              'Content-Type': 'application/json'
            }
          }
        );

        const ocrText = response.data.choices[0].message.content || '';
        functions.logger.info('OCR extraction successful for PDF, extracted text length:', ocrText.length);

        return ocrText || extractedText; // Return OCR text if available, otherwise original minimal text

      } catch (ocrError) {
        functions.logger.warn('OCR failed for image-based PDF:', ocrError.message);
        return extractedText; // Return whatever minimal text we have
      }
    }

    return extractedText;
  } catch (pdfError) {
    functions.logger.warn('PDF parsing failed, attempting OCR as fallback:', pdfError.message);

    // If PDF parsing completely fails, try OCR as a last resort
    try {
      const OPENAI_API_KEY = getOpenAIKey();

      if (!OPENAI_API_KEY) {
        functions.logger.warn('OpenAI API key not available for OCR fallback, cannot process PDF');
        throw new Error('Failed to extract text from PDF - parsing failed and OCR not available');
      }

      const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: 'gpt-4-vision-preview',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'This PDF could not be parsed normally. Please extract all visible text from this PDF document. Return only the extracted text content. If the PDF contains images, perform OCR to extract the text. Maintain structure and formatting as much as possible.'
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:application/pdf;base64,${base64Data}`
                  }
                }
              ]
            }
          ],
          max_tokens: 4000
        },
        {
          headers: {
            'Authorization': `Bearer ${OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const ocrText = response.data.choices[0].message.content || '';
      functions.logger.info('OCR fallback successful for PDF, extracted text length:', ocrText.length);

      return ocrText;

    } catch (ocrError) {
      functions.logger.error('Both PDF parsing and OCR failed:', { pdfError: pdfError.message, ocrError: ocrError.message });
      throw new Error('Failed to extract text from PDF - both parsing and OCR failed');
    }
  }
};

// DOCX text extraction
const extractTextFromDOCX = async (base64Data) => {
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch (error) {
    functions.logger.error('DOCX extraction failed:', error);
    throw new Error('Failed to extract text from DOCX');
  }
};

// DOC text extraction (using mammoth for .doc files)
const extractTextFromDOC = async (base64Data) => {
  try {
    const buffer = Buffer.from(base64Data, 'base64');
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch (error) {
    functions.logger.error('DOC extraction failed:', error);
    throw new Error('Failed to extract text from DOC');
  }
};

// CSV text extraction
const extractTextFromCSV = async (base64Data) => {
  try {
    const text = Buffer.from(base64Data, 'base64').toString('utf-8');
    return text;
  } catch (error) {
    functions.logger.error('CSV extraction failed:', error);
    throw new Error('Failed to extract text from CSV');
  }
};

// Image OCR using OpenAI Vision
const extractTextFromImage = async (base64Data, mimeType) => {
  const OPENAI_API_KEY = getOpenAIKey();

  if (!OPENAI_API_KEY) {
    functions.logger.warn('OpenAI API key not available for image OCR');
    throw new Error('Failed to extract text from image - OCR not available');
  }

  try {
    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4-vision-preview',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract all visible text from this image. Return only the extracted text, nothing else.'
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${base64Data}`
                }
              }
            ]
          }
        ],
        max_tokens: 4000
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data.choices[0].message.content || '';
  } catch (error) {
    functions.logger.error('Image OCR failed:', error);
    throw new Error('Failed to extract text from image');
  }
};

// Text normalization
const normalizeText = (text) => {
  if (!text) return '';

  return text
    .replace(/\u00A0/g, ' ')  // Replace non-breaking spaces
    .replace(/\s+/g, ' ')     // Normalize whitespace
    .replace(/[\r\n]+/g, '\n') // Normalize line breaks
    .trim();
};

// Enhanced date extraction with multiple patterns for immigration documents
const extractAllPotentialDates = (text) => {
  const dates = [];
  const normalizedText = text.toLowerCase();

  // Comprehensive date patterns for immigration documents
  const datePatterns = [
    // Standard formats: DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD
    /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})\b/g,
    // Month name formats: 15 January 2023, Jan 15, 2023
    /\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})\b/gi,
    // Reverse month formats: January 15, 2023
    /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/gi,
    // Year ranges: 2023-2028
    /\b(20\d{2})\s*[-–]\s*(20\d{2})\b/g,
    // Single years in context
    /\b(19|20)\d{2}\b/g
  ];

  datePatterns.forEach(pattern => {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const dateStr = match[0];
      const parsedDate = parseDateStringEnhanced(dateStr);
      if (parsedDate) {
        dates.push({
          raw: dateStr,
          parsed: parsedDate,
          index: match.index,
          context: getContext(text, match.index, 150),
          normalizedContext: getContext(normalizedText, match.index, 150)
        });
      }
    }
  });

  return dates;
};

// Enhanced date parsing with better format detection
const parseDateStringEnhanced = (dateStr) => {
  const monthNames = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };

  // Handle DD/MM/YYYY or MM/DD/YYYY
  const slashPattern = /^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/;
  const slashMatch = dateStr.match(slashPattern);
  if (slashMatch) {
    const [, part1, part2, year] = slashMatch.map(Number);
    // Assume DD/MM/YYYY for international documents, but try both interpretations
    const possibleDates = [
      { day: part1, month: part2, year }, // DD/MM/YYYY
      { day: part2, month: part1, year }  // MM/DD/YYYY
    ];

    for (const date of possibleDates) {
      if (isValidDate(date.day, date.month, date.year)) {
        return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
      }
    }
  }

  // Handle month name formats: "15 January 2023" or "January 15, 2023"
  const monthNamePattern = /(?:(\d{1,2})\s+)?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i;
  const monthMatch = dateStr.match(monthNamePattern);
  if (monthMatch) {
    const day = monthMatch[1] ? parseInt(monthMatch[1]) : parseInt(monthMatch[3]);
    const monthName = monthMatch[2].toLowerCase();
    const year = parseInt(monthMatch[4]);
    const month = monthNames[monthName];

    if (month && isValidDate(day, month, year)) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Handle year ranges: "2023-2028"
  const yearRangePattern = /\b(20\d{2})\s*[-–]\s*(20\d{2})\b/;
  const yearMatch = dateStr.match(yearRangePattern);
  if (yearMatch) {
    // For year ranges, return the start year as the date
    const startYear = parseInt(yearMatch[1]);
    if (startYear >= 1900 && startYear <= 2100) {
      return `${startYear}-01-01`; // Default to January 1st
    }
  }

  // Handle single years
  const yearPattern = /\b(19|20)\d{2}\b/;
  const yearOnlyMatch = dateStr.match(yearPattern);
  if (yearOnlyMatch && dateStr.trim().length <= 4) {
    const year = parseInt(yearOnlyMatch[0]);
    if (year >= 1900 && year <= 2100) {
      return `${year}-01-01`; // Default to January 1st
    }
  }

  return null;
};

// Validate date components
const isValidDate = (day, month, year) => {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return false;
  }

  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
         date.getMonth() === month - 1 &&
         date.getDate() === day;
};

// Classify dates based on document type and context keywords
const classifyDatesByDocumentType = (dates, text, documentType) => {
  const normalizedText = text.toLowerCase();

  // Document-specific keywords for different immigration document types
  const documentKeywords = {
    passport: {
      start: ['issued', 'issue date', 'date of issue', 'valid from', 'issuance', 'issued on'],
      expiry: ['expires', 'expiry', 'expiration', 'valid until', 'expiry date', 'valid to', 'exp']
    },
    visa: {
      start: ['issued', 'issue date', 'date of issue', 'valid from', 'entry', 'issued on'],
      expiry: ['expires', 'expiry', 'expiration', 'valid until', 'departure', 'valid to', 'exp']
    },
    residence_permit: {
      start: ['issued', 'issue date', 'valid from', 'granted', 'issued on'],
      expiry: ['expires', 'expiry', 'expiration', 'valid until', 'valid to', 'exp']
    },
    work_permit: {
      start: ['issued', 'issue date', 'valid from', 'granted', 'issued on'],
      expiry: ['expires', 'expiry', 'expiration', 'valid until', 'valid to', 'exp']
    },
    default: {
      start: ['issued', 'issue date', 'valid from', 'start', 'effective', 'issued on'],
      expiry: ['expires', 'expiry', 'expiration', 'valid until', 'end', 'valid to', 'exp']
    }
  };

  const keywords = documentKeywords[documentType] || documentKeywords.default;

  const classified = {
    startDates: [],
    expiryDates: [],
    unclassified: []
  };

  dates.forEach(date => {
    const context = date.normalizedContext;

    // Check for start date keywords
    const startMatch = keywords.start.some(keyword =>
      context.includes(keyword)
    );

    // Check for expiry date keywords
    const expiryMatch = keywords.expiry.some(keyword =>
      context.includes(keyword)
    );

    // Additional context analysis
    const startContextScore = calculateContextScore(context, keywords.start);
    const expiryContextScore = calculateContextScore(context, keywords.expiry);

    if (startMatch || startContextScore > expiryContextScore) {
      classified.startDates.push({ ...date, score: startContextScore });
    } else if (expiryMatch || expiryContextScore > startContextScore) {
      classified.expiryDates.push({ ...date, score: expiryContextScore });
    } else {
      classified.unclassified.push(date);
    }
  });

  return classified;
};

// Calculate context score based on keyword proximity and frequency
const calculateContextScore = (context, keywords) => {
  let score = 0;
  keywords.forEach(keyword => {
    const count = (context.match(new RegExp(keyword, 'g')) || []).length;
    score += count;

    // Bonus for proximity to date (within 20 characters)
    if (context.includes(keyword)) {
      score += 0.5;
    }
  });
  return score;
};

// Select best dates for the document with intelligent logic
const selectBestDatesForDocument = (classifiedDates, documentType) => {
  const selectBest = (dates) => {
    if (dates.length === 0) return null;
    if (dates.length === 1) return dates[0];

    // Sort by score (higher is better), then by position in document
    dates.sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      return a.index - b.index; // Earlier in document = higher priority
    });

    return dates[0];
  };

  let startDate = selectBest(classifiedDates.startDates);
  let expiryDate = selectBest(classifiedDates.expiryDates);

  // If we don't have explicit start/expiry dates, use unclassified dates
  if (!startDate && !expiryDate && classifiedDates.unclassified.length >= 2) {
    const sortedUnclassified = classifiedDates.unclassified
      .filter(d => d.parsed)
      .sort((a, b) => new Date(a.parsed) - new Date(b.parsed));

    startDate = sortedUnclassified[0];
    expiryDate = sortedUnclassified[sortedUnclassified.length - 1];
  }

  // For passports and visas, expiry should be after start date
  if (startDate && expiryDate) {
    const start = new Date(startDate.parsed);
    const expiry = new Date(expiryDate.parsed);

    if (expiry <= start) {
      // If expiry is before or equal to start, swap them
      [startDate, expiryDate] = [expiryDate, startDate];
    }
  }

  // Calculate confidence level
  const confidenceLevel = calculateDocumentConfidence(classifiedDates, startDate, expiryDate);

  return {
    startDate: startDate?.parsed || null,
    expiryDate: expiryDate?.parsed || null,
    confidenceLevel
  };
};

// Calculate confidence based on classification results
const calculateDocumentConfidence = (classifiedDates, startDate, expiryDate) => {
  const totalClassified = classifiedDates.startDates.length + classifiedDates.expiryDates.length;
  const totalDates = totalClassified + classifiedDates.unclassified.length;

  if (totalDates === 0) return 'low';

  // High confidence: Both dates found with explicit classification
  if (startDate && expiryDate && totalClassified >= 2) {
    return 'high';
  }

  // Medium confidence: At least one date found with good classification
  if ((startDate || expiryDate) && totalClassified >= 1) {
    return 'medium';
  }

  // Low confidence: Dates found but not well classified, or no dates
  return 'low';
};

// Custom date extraction model using OpenAI API for immigration documents
const extractDatesWithCustomModel = async (text, documentType) => {
  try {
    functions.logger.info('Using OpenAI API for date extraction for document type:', documentType);

    const OPENAI_API_KEY = getOpenAIKey();

    if (!OPENAI_API_KEY) {
      functions.logger.warn('OpenAI API key not available, falling back to regex extraction');
      return await extractDatesWithRegex(text);
    }

    // Prepare document type specific prompt
    const documentTypePrompts = {
      passport: "This is a passport document. Extract the issue date (start date) and expiry date (expiration date).",
      visa: "This is a visa document. Extract the issue date (start date) and expiry date (expiration date).",
      i_94: "This is an I-94 record. Extract the admission date (start date) and departure date (expiry date).",
      i_20: "This is an I-20 form. Extract the program start date and program end date.",
      opt_i20: "This is an OPT I-20 form. Extract the OPT start date and OPT end date.",
      stem_opt_i20: "This is a STEM OPT I-20 form. Extract the STEM OPT start date and end date.",
      ead_opt: "This is an OPT EAD card. Extract the card validity start date and expiry date.",
      ead_stem_opt: "This is a STEM OPT EAD card. Extract the card validity start date and expiry date.",
      i_797: "This is an I-797 approval notice. Extract the approval date and expiry date if available.",
      h1b_approval: "This is an H-1B approval notice. Extract the approval date and expiry date.",
      l1_approval: "This is an L-1 approval notice. Extract the approval date and expiry date.",
      o1_approval: "This is an O-1 approval notice. Extract the approval date and expiry date.",
      green_card: "This is a green card. Extract the issue date and expiry date.",
      conditional_green_card: "This is a conditional green card. Extract the issue date and expiry date.",
      advance_parole: "This is an advance parole document. Extract the issue date and expiry date.",
      tps_travel_auth: "This is a TPS travel authorization. Extract the issue date and expiry date.",
      default: "This is an immigration document. Extract the start date (issue date, valid from date) and end date (expiry date, valid until date)."
    };

    const typePrompt = documentTypePrompts[documentType] || documentTypePrompts.default;

    // Call OpenAI API for date extraction
    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-4',
        messages: [
          {
            role: 'user',
            content: `${typePrompt}

Document Content:
${text.substring(0, 15000)}  // Limit text to avoid token limits

Please analyze this document and extract the relevant dates. Return your response in the following JSON format only (no other text):

{
  "startDate": "YYYY-MM-DD",
  "expiryDate": "YYYY-MM-DD",
  "confidence": "high|medium|low",
  "reasoning": "brief explanation of how you identified the dates"
}

If you cannot find a start date, use null for startDate.
If you cannot find an expiry date, use null for expiryDate.
Only return valid dates in YYYY-MM-DD format.
If no dates are found, return both dates as null and confidence as "low".`
          }
        ],
        max_tokens: 1000
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      }
    );

    const openaiResponse = response.data.choices?.[0]?.message?.content || '';

    // Parse the JSON response
    let parsedResult;
    try {
      // Extract JSON from the response (OpenAI might add extra text)
      const jsonMatch = openaiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResult = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in OpenAI response');
      }
    } catch (parseError) {
      functions.logger.warn('Failed to parse OpenAI response as JSON:', openaiResponse);
      throw parseError;
    }

    // Validate and normalize the dates
    const normalizeDate = (dateStr) => {
      if (!dateStr || dateStr === 'null') return null;

      // Check if it's already in YYYY-MM-DD format
      const datePattern = /^\d{4}-\d{2}-\d{2}$/;
      if (datePattern.test(dateStr)) {
        // Validate the date
        const date = new Date(dateStr);
        if (!isNaN(date.getTime()) && date.getFullYear() >= 1900 && date.getFullYear() <= 2100) {
          return dateStr;
        }
      }

      functions.logger.warn('Invalid date format from OpenAI:', dateStr);
      return null;
    };

    const startDate = normalizeDate(parsedResult.startDate);
    const expiryDate = normalizeDate(parsedResult.expiryDate);
    const confidenceLevel = ['high', 'medium', 'low'].includes(parsedResult.confidence) ? parsedResult.confidence : 'low';

    const result = {
      startDate,
      expiryDate,
      confidenceLevel
    };

    functions.logger.info('OpenAI API date extraction result:', result);
    return result;

  } catch (error) {
    functions.logger.error('OpenAI API date extraction failed:', error.message);
    // Fallback to regex-based extraction
    functions.logger.info('Falling back to regex-based date extraction');
    return await extractDatesWithRegex(text);
  }
};

// Fallback regex-based date extraction
const extractDatesWithRegex = async (text) => {
  // Step 2: Detect all dates
  const detectedDates = detectAllDates(text);

  // Step 3: Classify dates by context
  const classifiedDates = classifyDates(detectedDates, text);

  // Step 4: Select best dates
  const selectedDates = selectBestDates(classifiedDates);

  // Step 5: Calculate confidence
  const confidenceLevel = calculateConfidence(classifiedDates, selectedDates);

  return {
    startDate: selectedDates.startDate,
    expiryDate: selectedDates.expiryDate,
    confidenceLevel
  };
};

// Date detection and parsing
const detectAllDates = (text) => {
  const dates = [];
  const datePatterns = [
    // ISO format: YYYY-MM-DD
    /\b(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g,
    // US format: MM/DD/YYYY
    /\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(19|20)\d{2}\b/g,
    // European format: DD/MM/YYYY
    /\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/g,
    // Month name formats
    /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(19|20)\d{2}\b/gi,
    // Year only (for some documents)
    /\b(19|20)\d{2}\b/g
  ];

  datePatterns.forEach(pattern => {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const dateStr = match[0];
      const parsedDate = parseDateString(dateStr);
      if (parsedDate) {
        dates.push({
          raw: dateStr,
          parsed: parsedDate,
          index: match.index,
          context: getContext(text, match.index, 100)
        });
      }
    }
  });

  return dates;
};

// Date parsing helper
const parseDateString = (dateStr) => {
  // Handle different date formats
  const formats = [
    // YYYY-MM-DD
    /^(\d{4})-(\d{2})-(\d{2})$/,
    // MM/DD/YYYY
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
    // DD/MM/YYYY
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
  ];

  for (const format of formats) {
    const match = dateStr.match(format);
    if (match) {
      let year, month, day;

      if (format.source.includes('YYYY-MM-DD')) {
        [year, month, day] = match.slice(1).map(Number);
      } else if (format.source.includes('MM/DD/YYYY')) {
        [month, day, year] = match.slice(1).map(Number);
      } else if (format.source.includes('DD/MM/YYYY')) {
        [day, month, year] = match.slice(1).map(Number);
      }

      // Validate date
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() === year &&
          date.getMonth() === month - 1 &&
          date.getDate() === day) {
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
  }

  // Handle month name formats
  const monthNames = {
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };

  const monthNamePattern = /(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})/i;
  const monthMatch = dateStr.match(monthNamePattern);

  if (monthMatch) {
    const monthName = monthMatch[1].toLowerCase();
    const day = parseInt(monthMatch[2]);
    const year = parseInt(monthMatch[3]);

    const month = monthNames[monthName];
    if (month && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() === year &&
          date.getMonth() === month - 1 &&
          date.getDate() === day) {
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
  }

  return null;
};

// Get context around a position
const getContext = (text, index, radius = 50) => {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end);
};

// Date classification using context keywords
const classifyDates = (dates, text) => {
  const startKeywords = [
    'issued on', 'date of issue', 'issue date', 'valid from', 'start date',
    'effective date', 'commencement', 'beginning', 'activation date'
  ];

  const expiryKeywords = [
    'expiry date', 'expires on', 'expiration date', 'valid until', 'valid thru',
    'expiry', 'expiration', 'ends on', 'termination date', 'end date'
  ];

  const classified = {
    startDates: [],
    expiryDates: [],
    unclassified: []
  };

  dates.forEach(date => {
    const context = date.context.toLowerCase();

    // Check for start date keywords
    const startMatch = startKeywords.some(keyword =>
      context.includes(keyword.toLowerCase())
    );

    // Check for expiry date keywords
    const expiryMatch = expiryKeywords.some(keyword =>
      context.includes(keyword.toLowerCase())
    );

    if (startMatch && !expiryMatch) {
      classified.startDates.push(date);
    } else if (expiryMatch && !startMatch) {
      classified.expiryDates.push(date);
    } else {
      classified.unclassified.push(date);
    }
  });

  return classified;
};

// Select best dates from classified results
const selectBestDates = (classifiedDates) => {
  const selectBest = (dates) => {
    if (dates.length === 0) return null;
    if (dates.length === 1) return dates[0];

    // Sort by keyword proximity (closer to keyword = higher score)
    dates.sort((a, b) => {
      const aDistance = Math.min(...a.context.split(' ').map((word, idx) =>
        ['issued', 'valid', 'from', 'until', 'expiry', 'expires'].includes(word.toLowerCase()) ? idx : Infinity
      ).filter(d => d !== Infinity));

      const bDistance = Math.min(...b.context.split(' ').map((word, idx) =>
        ['issued', 'valid', 'from', 'until', 'expiry', 'expires'].includes(word.toLowerCase()) ? idx : Infinity
      ).filter(d => d !== Infinity));

      return aDistance - bDistance;
    });

    return dates[0];
  };

  const startDate = selectBest(classifiedDates.startDates);
  const expiryDate = selectBest(classifiedDates.expiryDates);

  // If no classified dates, use earliest/latest from unclassified
  if (!startDate && !expiryDate && classifiedDates.unclassified.length >= 2) {
    const sorted = classifiedDates.unclassified
      .filter(d => d.parsed)
      .sort((a, b) => new Date(a.parsed) - new Date(b.parsed));

    return {
      startDate: sorted[0]?.parsed || null,
      expiryDate: sorted[sorted.length - 1]?.parsed || null
    };
  }

  return {
    startDate: startDate?.parsed || null,
    expiryDate: expiryDate?.parsed || null
  };
};

// Confidence calculation
const calculateConfidence = (classifiedDates, selectedDates) => {
  const totalDates = classifiedDates.startDates.length +
                    classifiedDates.expiryDates.length +
                    classifiedDates.unclassified.length;

  if (totalDates === 0) return 'low';

  // High confidence: Both dates found with explicit keywords
  if (selectedDates.startDate && selectedDates.expiryDate &&
      (classifiedDates.startDates.length > 0 || classifiedDates.expiryDates.length > 0)) {
    return 'high';
  }

  // Medium confidence: Dates found but may need verification
  if (selectedDates.startDate || selectedDates.expiryDate) {
    return 'medium';
  }

  return 'low';
};

// Main processing function
const processDocument = async (base64Data, mimeType, filename, documentType) => {
  try {
    functions.logger.info('Starting document processing', { filename, documentType });

    // Step 1: Clean base64 data (remove data URL prefix if present)
    let cleanBase64Data = base64Data;
    if (base64Data.includes(',')) {
      cleanBase64Data = base64Data.split(',')[1];
    }

    functions.logger.info('Clean base64 data length:', cleanBase64Data.length);

    // Step 1: Extract text
    const rawText = await extractTextFromFile(cleanBase64Data, mimeType, filename);
    functions.logger.info('Raw extracted text length:', rawText ? rawText.length : 0);
    functions.logger.info('Raw extracted text preview:', rawText ? rawText.substring(0, 200) : 'null');

    const normalizedText = normalizeText(rawText);
    functions.logger.info('Normalized text length:', normalizedText ? normalizedText.length : 0);

    if (!normalizedText) {
      functions.logger.warn('No text extracted from document, returning manual review required');
      return {
        startDate: null,
        expiryDate: null,
        extractedText: '',
        confidenceLevel: 'low',
        processingStatus: 'manual_review_required'
      };
    }

    // Step 2: Extract dates using custom model (with regex fallback)
    const dateResult = await extractDatesWithCustomModel(normalizedText, documentType);

    // Step 3: Determine processing status
    const processingStatus = (dateResult.startDate || dateResult.expiryDate)
      ? 'success'
      : 'manual_review_required';

    const result = {
      startDate: dateResult.startDate,
      expiryDate: dateResult.expiryDate,
      extractedText: normalizedText,
      confidenceLevel: dateResult.confidenceLevel,
      processingStatus
    };

    functions.logger.info('Document processing completed', {
      filename,
      startDate: result.startDate,
      expiryDate: result.expiryDate,
      confidenceLevel: result.confidenceLevel,
      processingStatus: result.processingStatus
    });

    return result;

  } catch (error) {
    functions.logger.error('Document processing failed:', error);
    return {
      startDate: null,
      expiryDate: null,
      extractedText: '',
      confidenceLevel: 'low',
      processingStatus: 'manual_review_required'
    };
  }
};

module.exports = { processDocument };
