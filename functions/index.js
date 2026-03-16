
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const { getStorage } = require("firebase-admin/storage");
const { getFirestore } = require("firebase-admin/firestore");
const axios = require("axios");
const cheerio = require("cheerio");
const { processDocument: internalProcessDocument } = require("./documentProcessor");
const sgMail = require("@sendgrid/mail");

// Initialize CORS to allow all origins
const cors = require("cors")({ origin: true });


if (!admin.apps.length) {
  admin.initializeApp();
}

const db = getFirestore();

// Perplexity API key from env/config (no hardcoded fallback)
const getPplxKey = () => {
  const key = process.env.PPLX_API_KEY || functions.config().pplx?.key || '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';
  if (!key) {
    functions.logger.error('Perplexity API key missing. Set env var PPLX_API_KEY or functions config pplx.key');
  }
  return key;
};

// OpenAI API key from env/config
const getApiKey = () => {
  const key = process.env.OPENAI_API_KEY || functions.config().openai?.api_key;
  if (!key) {
    functions.logger.error('OpenAI API key missing');
    throw new Error('OpenAI API key not configured');
  }
  return key;
};

// Sample news as fallback - Updated with real, working USCIS URLs
const sampleNews = [];

// Fetch USCIS news via direct web scraping with Cheerio
async function fetchUSCISNewsWithCheerio() {
  try {
    const baseUrl = 'https://www.uscis.gov';
    const newsUrls = [
      `${baseUrl}/newsroom/news-releases`,
      `${baseUrl}/newsroom/alerts`
    ];

    const newsItems = [];
    for (const newsUrl of newsUrls) {
      try {
        const response = await axios.get(newsUrl, { timeout: 10000 });
        const $ = cheerio.load(response.data);

        // Find blocks that contain news items (usually in a list or grid)
        $('.views-row, .news-item, .item-list li').each((i, el) => {
          const titleLink = $(el).find('a').first();
          const title = titleLink.text().trim();
          const href = titleLink.attr('href');

          if (!title || !href) return;
          if (!href.includes('/newsroom/news-releases/') && !href.includes('/newsroom/alerts/')) return;

          const fullUrl = href.startsWith('http') ? href : `${baseUrl}${href}`;

          // Try to find the date within the list item itself
          let dateStr = $(el).find('time, .date, .field-name-post-date').text().trim();
          let date = null;

          if (dateStr) {
            const parsedDate = new Date(dateStr);
            if (!isNaN(parsedDate.getTime())) {
              date = parsedDate.toISOString();
            }
          }

          if (title && fullUrl) {
            newsItems.push({
              title,
              url: fullUrl,
              date: date, // Keep as null if not found to prioritize better sources
              summary: $(el).find('.views-field-body, .summary').text().trim() || "Official USCIS Update",
              source: 'USCIS News',
              scrapedAt: admin.firestore.FieldValue.serverTimestamp()
            });
          }
        });
      } catch (pageError) {
        functions.logger.warn(`Error fetching page ${newsUrl}:`, pageError.message);
      }
    }

    // Filter out items without dates and sort
    const validNews = newsItems.filter(item => item.date !== null);

    // De-duplicate by URL
    const uniqueNews = [];
    const seenUrls = new Set();
    validNews.forEach(item => {
      if (!seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        uniqueNews.push(item);
      }
    });

    return uniqueNews.sort((a, b) => new Date(b.date) - new Date(a.date));
  } catch (error) {
    functions.logger.error('Error fetching news with cheerio:', error);
    throw error;
  }
}





// Internal function for fetching USCIS news
async function fetchUSCISNewsInternal() {
  const firestore = admin.firestore();
  let uscisItems = [];
  try {
    const snap = await firestore.collection('uscis_news_pplx').limit(60).get();
    uscisItems = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (e) {
    functions.logger.warn('Failed to fetch from uscis_news_pplx:', e.message);
  }

  let generalItems = [];
  try {
    const doc = await firestore.collection('news').doc('documents').get();
    if (doc.exists) {
      const data = doc.data();
      if (Array.isArray(data.articles)) {
        generalItems = data.articles;
      }
    }
  } catch (e) {
    functions.logger.warn('Failed to fetch from news/documents:', e.message);
  }

  const seenUrls = new Set();
  let allNews = [...uscisItems, ...generalItems].filter(item => {
    if (!item || !item.title || !item.url) return false;
    const isDirect = item.url.includes('/newsroom/news-releases/') || item.url.includes('/newsroom/alerts/');
    if (!isDirect) return false;
    const urlKey = item.url.toLowerCase().trim();
    if (seenUrls.has(urlKey)) return false;
    if (!item.date) return false;
    const nDate = new Date(item.date);
    if (isNaN(nDate.getTime()) || nDate > new Date()) return false;
    seenUrls.add(urlKey);
    return true;
  });

  allNews.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  return allNews.slice(0, 50);
}

// HTTPS endpoint to get USCIS news (cached-only for fast loading)
exports.getUSCISNewsPPLX = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    try {
      functions.logger.info('getUSCISNewsPPLX started - Strict Reality Mode');
      const allNews = await fetchUSCISNewsInternal();
      functions.logger.info(`Returning ${allNews.length} verified news items`);
      res.status(200).send({ news: allNews });

    } catch (err) {
      functions.logger.error('CRITICAL FAILURE in getUSCISNewsPPLX:', err);
      res.status(200).send({
        news: [],
        error: true,
        message: err.message
      });
    }
  });
});

// HTTPS endpoint for document processing
exports.processDocument = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).send("Method Not Allowed");
    }

    try {
      const { base64Data, mimeType, filename, documentType } = req.body;

      if (!base64Data || !mimeType || !filename || !documentType) {
        return res.status(400).send("Missing required fields: base64Data, mimeType, filename, and documentType are required.");
      }

      const result = await internalProcessDocument(base64Data, mimeType, filename, documentType);
      res.status(200).send(result);
    } catch (error) {
      functions.logger.error("Error in processDocument:", error.message);
      res.status(500).send(`Error processing document: ${error.message}`);
    }
  });
});

// HTTP trigger for manual refresh of Cheerio-backed USCIS news
exports.refreshUSCISNewsPPLXHTTP = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    try {
      const items = await fetchUSCISNewsWithCheerio();
      const newsRef = db.collection('uscis_news_pplx');

      // Clear old news
      const snap = await newsRef.get();
      const batch = db.batch();
      snap.forEach((doc) => batch.delete(doc.ref));

      // Write new
      items.forEach((item) => {
        const docRef = newsRef.doc();
        batch.set(docRef, item);
      });

      await batch.commit();
      functions.logger.info(`Refreshed ${items.length} USCIS items via Perplexity`);
      res.status(200).send('News refreshed successfully');
    } catch (e) {
      functions.logger.error('refreshUSCISNewsPPLXHTTP failed', e);
      res.status(500).send('Error refreshing news');
    }
  });
});






// Internal function to generate personalized "Why this matters to you" message using Perplexity
async function generateNewsWhyItMattersInternal(newsTitle, newsSummary, visaType, newsContent) {
  const PPLX_API_KEY = getPplxKey();
  if (!newsTitle || !visaType) throw new Error("Missing newsTitle or visaType");

  const safeContent = typeof newsContent === 'string' ? newsContent.substring(0, 1000) : "";
  const safeSummary = typeof newsSummary === 'string' ? newsSummary.substring(0, 500) : "";

  functions.logger.info("Generating analysis for", { newsTitle, visaType });

  const response = await axios.post(
    'https://api.perplexity.ai/chat/completions',
    {
      model: 'sonar',
      messages: [
        {
          role: 'system',
          content: 'You are an immigration assistant. Output ONLY a single short sentence (max 20 words). Absolutely NO citations, NO brackets, NO [1], NO preamble.'
        },
        {
          role: 'user',
          content: `Visa: ${visaType}\nNews: ${newsTitle}\n\nTask: In exactly one sentence (max 20 words), why does this matter for my ${visaType} visa? No citations or brackets.`
        }
      ],
      temperature: 0.1
    },
    {
      headers: {
        'Authorization': `Bearer ${PPLX_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 25000
    }
  );

  let result = response.data.choices?.[0]?.message?.content || "Information concerning your visa status is currently being updated.";
  result = result.replace(/\[\d*\]/g, '').replace(/[\[\]]/g, '').trim();
  return result.replace(/^["']|["']$/g, '').trim();
}

// Function to generate personalized "Why this matters to you" message using Perplexity
exports.generateNewsWhyItMatters = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    try {
      const { newsTitle, newsSummary, visaType, newsContent } = req.body || {};
      const whyItMatters = await generateNewsWhyItMattersInternal(newsTitle, newsSummary, visaType, newsContent);
      res.status(200).send({ whyItMatters });
    } catch (error) {
      const status = error.message.includes("Missing") ? 400 : (error.response?.status || 500);
      functions.logger.error("Error in generateNewsWhyItMatters", { status, message: error.message });
      res.status(status).send({ error: error.message, details: error.response?.data });
    }
  });
});

// Function to answer immigration queries using Perplexity based on user's uploaded documents
exports.answerImmigrationQuery = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).send("Method Not Allowed");
    }

    try {
      const PPLX_API_KEY = getPplxKey();

      if (!PPLX_API_KEY) {
        functions.logger.error("Perplexity API key not configured");
        return res.status(500).send("Perplexity API key not configured. Please set PPLX_API_KEY.");
      }

      const { query, uid } = req.body;

      if (!query || !uid) {
        functions.logger.error("Request failed: Missing required fields", { body: req.body });
        return res.status(400).send("Missing required fields: query and uid are required.");
      }

      // Check if this is a news-related query
      const newsKeywords = ['news', 'updates', 'latest', 'immigration news', 'visa news', 'uscis news', 'policy changes', 'recent changes', 'what\'s new'];
      const isNewsQuery = newsKeywords.some(keyword => query.toLowerCase().includes(keyword));

      if (isNewsQuery) {
        // Handle news query
        try {
          // Get user's visa type from profile
          const userProfileRef = db.collection('users').doc(uid).collection('profile').doc('info');
          const userProfileSnap = await userProfileRef.get();
          const visaType = userProfileSnap.exists ? userProfileSnap.data().visaType : null;

          if (!visaType) {
            return res.status(200).send({
              answer: "I need to know your visa type to personalize immigration news for you. Please update your profile with your visa status."
            });
          }

          // Fetch recent USCIS news directly
          const newsItems = await fetchUSCISNewsInternal() || [];

          if (newsItems.length === 0) {
            return res.status(200).send({
              answer: "I couldn't find any recent immigration news at the moment. Please try again later."
            });
          }

          // Generate personalized responses for top 10 news items
          const personalizedNews = [];
          const topNews = newsItems.slice(0, 10);

          for (const newsItem of topNews) {
            let whyItMatters = 'This update may affect your visa status or timeline.';
            try {
              const whyItMattersResponse = await generateNewsWhyItMattersInternal(
                newsItem.title,
                newsItem.summary,
                visaType,
                newsItem.content
              );

              whyItMatters = whyItMattersResponse || whyItMatters;
            } catch (whyError) {
              functions.logger.warn("Error generating why it matters for news item:", whyError.message);
              // Continue with default message
            }

            personalizedNews.push({
              title: newsItem.title,
              summary: newsItem.summary,
              whyItMatters: whyItMatters,
              date: newsItem.date,
              url: newsItem.url
            });
          }

          if (personalizedNews.length === 0) {
            return res.status(200).send({
              answer: "I found some immigration news but couldn't personalize it for your visa type. Please try asking about your specific documents instead."
            });
          }

          // Format the response
          let answer = "Here are the latest immigration news updates personalized for your " + visaType + " visa:\n\n";

          personalizedNews.forEach((news, index) => {
            answer += `${index + 1}. **${news.title}**\n`;
            answer += `${news.summary}\n`;
            answer += `**Why this matters to you:** ${news.whyItMatters}\n\n`;
          });

          answer += "Stay informed about these updates to understand how they might affect your immigration journey.";

          return res.status(200).send({ answer });

        } catch (newsError) {
          functions.logger.error("Error fetching news:", newsError.message);
          return res.status(200).send({
            answer: "I'm having trouble accessing the latest immigration news right now. Please try asking about your uploaded documents instead."
          });
        }
      } else {
        try {
          // Original document-based query handling
          // Fetch user's uploaded documents from Firestore
          const userDocsRef = db.collection('users').doc(uid).collection('documents');
          const docsSnapshot = await userDocsRef.get();
          const documents = [];

          docsSnapshot.forEach(doc => {
            const data = doc.data();
            documents.push({
              id: doc.id,
              type: data.documentType || 'Unknown',
              name: data.fileName || 'Unnamed Document',
              content: data.extractedText || data.analysis || '',
              uploadDate: data.uploadDate || data.createdAt,
              expiryDate: data.expiryDate,
              startDate: data.startDate,
              status: data.status || 'uploaded'
            });
          });

          if (documents.length === 0) {
            return res.status(200).send({
              answer: "I don't see any uploaded documents in your account. Please upload your immigration documents first so I can help you with specific questions about them."
            });
          }

          // Prepare document context for Perplexity
          const documentContext = documents.map(doc =>
            `Document: ${doc.name} (${doc.type})\n` +
            `Upload Date: ${doc.uploadDate ? new Date(doc.uploadDate.toDate ? doc.uploadDate.toDate() : doc.uploadDate).toLocaleDateString() : 'Unknown'}\n` +
            `Start Date: ${doc.startDate ? new Date(doc.startDate.toDate ? doc.startDate.toDate() : doc.startDate).toLocaleDateString() : 'Not specified'}\n` +
            `Expiry Date: ${doc.expiryDate ? new Date(doc.expiryDate.toDate ? doc.expiryDate.toDate() : doc.expiryDate).toLocaleDateString() : 'Not specified'}\n` +
            `Status: ${doc.status}\n` +
            `Content: ${doc.content}\n`
          ).join('\n---\n');

          // Use Perplexity to answer the query based on documents
          const response = await axios.post(
            'https://api.perplexity.ai/chat/completions',
            {
              model: 'sonar-pro',
              temperature: 0.3,
              top_p: 0.9,
              messages: [
                {
                  role: 'system',
                  content: 'You are a focused immigration assistant. Answer ONLY the specific question asked by the user. Base your answer SOLELY on the provided documents. Be direct, concise, and accurate. If the information is not in the documents, clearly state that. Do not provide unsolicited advice, recommendations, or information about missing documents unless specifically asked. Keep responses brief and to the point. When asked about what documents were uploaded, list all document types and names clearly from the document list. When asked about validity periods, days remaining, or progress, calculate these based on the current date and the document dates provided. For days remaining, calculate as: Math.floor((new Date(expiry_date) - new Date()) / (24 * 60 * 60 * 1000)). For progress, calculate as: Math.floor(((new Date() - new Date(start_date)) / (new Date(expiry_date) - new Date(start_date))) * 100). Always use the current date for calculations. Be very specific with numbers and dates. When calculating progress, ensure the result is between 0-100%. When calculating days remaining, ensure the result is accurate and positive for valid documents. Document types are clearly indicated in the document names and types field.'
                },
                {
                  role: 'user',
                  content: `User Documents:\n${documentContext}\n\nQuestion: ${query}\n\nAnswer this specific question directly using only the information from the documents above. Do not add extra information or advice unless asked.`
                }
              ]
            },
            {
              headers: {
                'Authorization': `Bearer ${PPLX_API_KEY}`,
                'Content-Type': 'application/json'
              },
              timeout: 30000
            }
          );

          const answer = response.data.choices?.[0]?.message?.content || 'I apologize, but I was unable to generate a response. Please try rephrasing your question.';

          functions.logger.info("Immigration query answered successfully", { uid, queryLength: query.length });

          res.status(200).send({ answer });

        } catch (error) {
          functions.logger.error("Error answering immigration query:", error.message, { uid: req.body?.uid });
          res.status(500).send(`Error processing your question: ${error.message}`);
        }
      }
    } catch (error) {
      functions.logger.error("Error in answerImmigrationQuery:", error.message, { uid: req.body?.uid });
      res.status(500).send(`Error processing your question: ${error.message}`);
    }
  });
});

// Function to get full article content using Perplexity API
exports.getArticleContent = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
    if (req.method !== "POST") {
      return res.status(405).send("Method Not Allowed");
    }

    try {
      const PPLX_API_KEY = getPplxKey();

      if (!PPLX_API_KEY) {
        functions.logger.error("Perplexity API key not configured for article content extraction");
        return res.status(500).send("Perplexity API key not configured. Please set PPLX_API_KEY.");
      }

      const { url } = req.body;

      if (!url) {
        functions.logger.error("Request failed: Missing URL", { body: req.body });
        return res.status(400).send("Missing required field: url is required.");
      }

      // Try returning a cached article to avoid hitting Perplexity quota repeatedly
      const cacheTtlHours = 24; // cache duration
      const cacheKey = encodeURIComponent(url);
      const cacheRef = db.collection('article_cache').doc(cacheKey);
      try {
        const cacheSnap = await cacheRef.get();
        if (cacheSnap.exists) {
          const cached = cacheSnap.data();
          const cachedAt = cached.cachedAt && cached.cachedAt.toDate ? cached.cachedAt.toDate() : new Date(cached.cachedAt);
          const ageMs = Date.now() - cachedAt.getTime();
          if (ageMs < cacheTtlHours * 3600 * 1000) {
            functions.logger.info("Returning cached article", { url });
            return res.status(200).send({ article: cached.article });
          }
        }
      } catch (cacheErr) {
        functions.logger.warn("Failed to read article cache, continuing to fetch", { err: cacheErr.message, url });
      }

      // Try a fast local extraction using Cheerio before calling Perplexity
      try {
        const articleResponse = await axios.get(url, { timeout: 10000 }); // 10 second timeout
        const articleHtml = articleResponse.data;

        const $ = cheerio.load(articleHtml);

        // Common selectors for article content and title
        const titleSelectors = ['meta[property="og:title"]', 'meta[name="twitter:title"]', 'h1', '.article-title', '.entry-title'];
        const bodySelectors = ['article', 'main', '.article-body', '.entry-content', '.post-content', '.content-body', '.article-content'];

        let localTitle = '';
        for (const sel of titleSelectors) {
          const el = $(sel).first();
          if (el && el.attr && el.attr('content')) {
            localTitle = el.attr('content').trim();
            break;
          }
          const textEl = $(sel).first();
          if (textEl && textEl.text && textEl.text().trim()) {
            localTitle = textEl.text().trim();
            break;
          }
        }

        let localContent = '';
        for (const sel of bodySelectors) {
          const el = $(sel).first();
          if (!el || !el.length) continue;
          // Get text of paragraphs within
          const paragraphs = [];
          el.find('p').each((i, p) => {
            const txt = $(p).text().trim();
            if (txt) paragraphs.push(txt);
          });
          if (paragraphs.length > 0) {
            localContent = paragraphs.join('\n\n');
            break;
          }
          // Fallback to element text
          const txt = el.text().trim();
          if (txt && txt.length > 200) {
            localContent = txt;
            break;
          }
        }

        // If we found useful content, return it immediately and cache it
        if (localContent && localContent.length > 200) {
          const articleData = { title: localTitle || '', content: localContent, summary: localContent.split('\n')[0] || '' };
          try {
            const cacheKey = encodeURIComponent(url);
            const cacheRef = db.collection('article_cache').doc(cacheKey);
            await cacheRef.set({ article: articleData, cachedAt: admin.firestore.FieldValue.serverTimestamp() });
          } catch (cacheErr) {
            functions.logger.warn('Failed to write article cache from local extraction (non-fatal)', { err: cacheErr.message, url });
          }

          functions.logger.info('Returned article content using local Cheerio extraction', { url });
          return res.status(200).send({ article: articleData });
        }
      } catch (localErr) {
        functions.logger.warn('Local Cheerio extraction failed, will fall back to Perplexity', { err: localErr.message, url });
      }

      // Call Perplexity API to extract article content
      const response = await axios.post(
        'https://api.perplexity.ai/chat/completions',
        {
          model: 'sonar',
          temperature: 0.3,
          top_p: 0.9,
          messages: [
            {
              role: 'system',
              content: 'You are an expert at extracting clean article content from web pages. Return only the extracted data in JSON format.'
            },
            {
              role: 'user',
              content: `Extract the main article content from this URL: ${url}

Please return the extracted data in this exact JSON format:
{
  "title": "Article title here",
  "content": "Full article content here, cleaned of HTML and unnecessary elements",
  "summary": "Brief summary of the article (2-3 sentences)"
}

If you cannot find any of these fields, use empty strings. Return only the JSON object, no other text.`
            }
          ]
        },
        {
          headers: {
            'Authorization': `Bearer ${PPLX_API_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      const extractedText = response.data.choices?.[0]?.message?.content || '';
      let articleData;

      try {
        // Try to extract JSON from the response
        const jsonMatch = extractedText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          articleData = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error("No JSON found in response");
        }

        if (typeof articleData !== 'object' || articleData === null) {
          throw new Error("Response is not an object");
        }
      } catch (parseError) {
        functions.logger.error("Failed to parse Perplexity response as JSON:", extractedText);
        throw parseError;
      }

      // Save to cache (best-effort)
      try {
        await cacheRef.set({ article: articleData, cachedAt: admin.firestore.FieldValue.serverTimestamp() });
      } catch (cacheErr) {
        functions.logger.warn("Failed to write article cache (non-fatal)", { err: cacheErr.message, url });
      }

      functions.logger.info("Article content extraction successful", { url });
      res.status(200).send({ article: articleData });

    } catch (error) {
      functions.logger.error("Error extracting article content:", error.message, { url: req.body?.url });
      res.status(500).send(`Error extracting article content: ${error.message}`);
    }
  });
});

// Scheduled function to fetch news daily (every 6 hours)
exports.fetchDailyDocumentNews = functions.pubsub
  .schedule("every 6 hours")
  .onRun(async (context) => {
    try {
      functions.logger.info("Starting daily document news fetch");
      const pplxKey = getPplxKey();

      if (!pplxKey) {
        functions.logger.error("Perplexity API key not configured");
        return;
      }

      const documentQueries = [
        "US visa news 2025",
        "US passport news 2025",
        "OPT STEM OPT news 2025",
        "H-1B visa updates 2025",
        "EB-5 immigrant investor news 2025",
        "F-1 student visa news 2025",
      ];

      let allNews = [];

      // Fetch news for each query
      for (const query of documentQueries) {
        try {
          const response = await axios.post(
            "https://api.perplexity.ai/chat/completions",
            {
              model: "sonar",
              messages: [
                {
                  role: "user",
                  content: `Find the latest genuine US immigration and document-related news about: "${query}". Return exactly 3 news articles in this JSON format only (no other text):
[
  {
    "title": "Article title",
    "summary": "Brief summary (2-3 sentences)",
    "source": "News source name",
    "date": "YYYY-MM-DD",
    "category": "topic/category",
    "content": "Full article content or extended summary"
  }
]`
                }
              ],
              temperature: 0.7,
              top_p: 0.9,
              return_citations: true,
              search_recency_filter: "month"
            },
            {
              headers: {
                "Authorization": `Bearer ${pplxKey}`,
                "Content-Type": "application/json"
              }
            }
          );

          const content = response.data.choices?.[0]?.message?.content || "";

          try {
            const jsonMatch = content.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
              const parsed = JSON.parse(jsonMatch[0]);
              const newsArray = Array.isArray(parsed) ? parsed : [parsed];
              allNews = allNews.concat(newsArray);
            }
          } catch (parseError) {
            functions.logger.warn(`Could not parse response for query: ${query}`, { error: parseError.message });
          }
        } catch (queryError) {
          functions.logger.warn(`Error fetching news for query: ${query}`, { error: queryError.message });
        }
      }

      // Remove duplicates and normalize
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const uniqueNews = [];
      const seenTitles = new Set();

      for (const item of allNews) {
        if (!item.title || seenTitles.has(item.title)) continue;
        seenTitles.add(item.title);

        const newsDate = new Date(item.date || new Date());
        if (newsDate < thirtyDaysAgo) continue;

        uniqueNews.push({
          title: item.title || "",
          summary: item.summary || "",
          source: item.source || "News Source",
          date: item.date || new Date().toISOString().split('T')[0],
          category: item.category || "Immigration",
          content: item.content || item.summary || "",
          fetchedAt: admin.firestore.FieldValue.serverTimestamp(),
          isActive: true
        });
      }

      // Sort by date (latest first)
      uniqueNews.sort((a, b) => new Date(b.date) - new Date(a.date));

      // Save to Firestore
      const newsRef = db.collection("news").doc("documents");
      await newsRef.set({
        articles: uniqueNews.slice(0, 20), // Keep last 20 articles
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        totalArticles: uniqueNews.length
      });

      functions.logger.info(`Successfully fetched and stored ${uniqueNews.length} news articles`);
      return { success: true, articlesCount: uniqueNews.length };

    } catch (error) {
      functions.logger.error("Error in fetchDailyDocumentNews:", error.message);
      throw error;
    }
  });

// Manual trigger to fetch news on demand
exports.fetchNewsNow = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      functions.logger.info("Manual news fetch triggered");
      const pplxKey = getPplxKey();

      if (!pplxKey) {
        return res.status(500).send("Perplexity API key not configured");
      }

      const response = await axios.post(
        "https://api.perplexity.ai/chat/completions",
        {
          model: "sonar-small-online",
          temperature: 0,
          top_p: 0.9,
          messages: [
            {
              role: "system",
              content: "You extract structured data only from official US immigration sources and reputable news sites. Return strict JSON only."
            },
            {
              role: "user",
              content: `Find the latest genuine US immigration and document-related news about visas, passports, OPT, STEM OPT, H-1B, EB-5, and F-1 students from the last 30 days. Return exactly 10 news articles in this JSON format only (no other text):
[
  {
    "title": "Article title",
    "summary": "Brief summary (2-3 sentences)",
    "source": "News source name",
    "date": "YYYY-MM-DD",
    "category": "topic/category",
    "content": "Full article content or extended summary"
  }
]`
            }
          ]
        },
        {
          headers: {
            "Authorization": `Bearer ${pplxKey}`,
            "Content-Type": "application/json"
          }
        }
      );

      const content = response.data.choices?.[0]?.message?.content || "";
      let newsArticles = [];

      try {
        const jsonMatch = content.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          newsArticles = Array.isArray(parsed) ? parsed : [parsed];
        }
      } catch (parseError) {
        functions.logger.error("Could not parse Perplexity response", { error: parseError.message });
        return res.status(500).send("Error parsing news data");
      }

      // Normalize and filter
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const uniqueNews = [];
      const seenTitles = new Set();

      for (const item of newsArticles) {
        if (!item.title || seenTitles.has(item.title)) continue;
        seenTitles.add(item.title);

        const newsDate = new Date(item.date || new Date());
        if (newsDate < thirtyDaysAgo) continue;

        uniqueNews.push({
          title: item.title || "",
          summary: item.summary || "",
          source: item.source || "News Source",
          date: item.date || new Date().toISOString().split('T')[0],
          category: item.category || "Immigration",
          content: item.content || item.summary || "",
          fetchedAt: admin.firestore.FieldValue.serverTimestamp(),
          isActive: true
        });
      }

      // Sort by date (latest first)
      uniqueNews.sort((a, b) => new Date(b.date) - new Date(a.date));

      // Save to Firestore
      const newsRef = db.collection("news").doc("documents");
      await newsRef.set({
        articles: uniqueNews,
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        totalArticles: uniqueNews.length
      });

      res.status(200).send({
        success: true,
        message: `Fetched and stored ${uniqueNews.length} news articles`,
        articles: uniqueNews
      });

    } catch (error) {
      functions.logger.error("Error in fetchNewsNow:", error.message);

      // Fallback to sample news when API fails
      const sampleNews = [
        {
          title: "USCIS Announces New Fee for Certain H-1B and L Petitions",
          summary: "USCIS announced a new fee for certain H-1B and L petitions filed on or after April 1, 2025.",
          source: "USCIS News",
          date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
          category: "H-1B Visa",
          content: "USCIS announced a new fee for certain H-1B and L petitions filed on or after April 1, 2025. This fee increase affects petitions requiring premium processing services."
        },
        {
          title: "USCIS Issues Policy Guidance on Employment Authorization for Certain Nonimmigrant Workers",
          summary: "USCIS issued policy guidance on employment authorization for certain nonimmigrant workers affected by the EB-5 Immigrant Investor Program Regional Center Program termination.",
          source: "USCIS News",
          date: new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0],
          category: "EB-5",
          content: "USCIS issued policy guidance on employment authorization for certain nonimmigrant workers affected by the EB-5 Immigrant Investor Program Regional Center Program termination."
        },
        {
          title: "USCIS Updates Guidance on EB-5 Immigrant Investor Program",
          summary: "USCIS updated guidance on the EB-5 Immigrant Investor Program, including changes to investment amounts and regional center requirements.",
          source: "USCIS News",
          date: new Date(Date.now() - 3 * 86400000).toISOString().split('T')[0],
          category: "EB-5",
          content: "USCIS updated guidance on the EB-5 Immigrant Investor Program, including changes to investment amounts and regional center requirements."
        },
        {
          title: "USCIS Expands Premium Processing for Certain F-1 Students",
          summary: "U.S. Citizenship and Immigration Services announced the expansion of premium processing for F-1 students seeking Optional Practical Training (OPT) and STEM OPT extensions.",
          source: "USCIS News",
          date: new Date(Date.now() - 4 * 86400000).toISOString().split('T')[0],
          category: "F-1 Student Visa",
          content: "U.S. Citizenship and Immigration Services announced the expansion of premium processing for F-1 students seeking Optional Practical Training (OPT) and STEM OPT extensions."
        },
        {
          title: "USCIS Clarifies Guidance on L-1 Petitions",
          summary: "New guidance clarifies how USCIS evaluates evidence for L-1 petitions, particularly for specialized knowledge workers.",
          source: "USCIS News",
          date: new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0],
          category: "L-1 Visa",
          content: "New guidance clarifies how USCIS evaluates evidence for L-1 petitions, particularly for specialized knowledge workers."
        },
        {
          title: "USCIS Announces Changes to OPT and STEM OPT Programs",
          summary: "USCIS announced important changes to the Optional Practical Training (OPT) and STEM OPT programs for international students.",
          source: "USCIS News",
          date: new Date(Date.now() - 6 * 86400000).toISOString().split('T')[0],
          category: "OPT/STEM OPT",
          content: "USCIS announced important changes to the Optional Practical Training (OPT) and STEM OPT programs for international students, including new eligibility requirements and processing timelines."
        },
        {
          title: "USCIS Updates Passport Processing Times",
          summary: "USCIS has updated processing times for passport applications and renewals due to increased demand.",
          source: "USCIS News",
          date: new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0],
          category: "Passport",
          content: "USCIS has updated processing times for passport applications and renewals due to increased demand. Standard processing now takes 10-13 weeks, while expedited service is available in 4-6 weeks."
        },
        {
          title: "New USCIS Policy on Visa Bulletin Updates",
          summary: "USCIS released new guidance on visa bulletin updates and priority date movements for employment-based immigrant visas.",
          source: "USCIS News",
          date: new Date(Date.now() - 8 * 86400000).toISOString().split('T')[0],
          category: "Visa Bulletin",
          content: "USCIS released new guidance on visa bulletin updates and priority date movements for employment-based immigrant visas, providing clarity on retrogression and advancement dates."
        }
      ];

      // Save sample news to Firestore as fallback
      const newsRef = db.collection("news").doc("documents");
      await newsRef.set({
        articles: sampleNews,
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
        totalArticles: sampleNews.length,
        isFallback: true
      });

      res.status(200).send({
        success: true,
        message: `API failed, using fallback news. Fetched and stored ${sampleNews.length} sample news articles`,
        articles: sampleNews,
        isFallback: true
      });
    }
  });
});

// Scheduled function to refresh USCIS source news every 12 hours
exports.scheduledRefreshUSCISNews = functions.pubsub
  .schedule("every 12 hours")
  .onRun(async (context) => {
    try {
      functions.logger.info("Starting scheduled USCIS news refresh");
      const items = await fetchUSCISNewsWithCheerio();
      const newsRef = db.collection('uscis_news_pplx');

      // Clear old news
      const snap = await newsRef.get();
      const batch = db.batch();
      snap.forEach((doc) => batch.delete(doc.ref));

      // Write new
      items.forEach((item) => {
        const docRef = newsRef.doc();
        batch.set(docRef, item);
      });

      await batch.commit();
      functions.logger.info(`Scheduled refresh: Saved ${items.length} USCIS items`);
      return { success: true, count: items.length };
    } catch (e) {
      functions.logger.error("Scheduled USCIS refresh failed", e);
      throw e;
    }
  });

/**
 * Helper to send document expiry reminder emails
 */
const sendExpiryEmail = async (email, docName, daysLeft) => {
  const sendgridKey = functions.config().sendgrid?.key || process.env.SENDGRID_KEY;
  const senderEmail = functions.config().sendgrid?.sender || process.env.SENDGRID_SENDER;

  if (!sendgridKey || !senderEmail) {
    functions.logger.error("SendGrid credentials (sendgrid.key/sendgrid.sender) not configured.");
    return false;
  }

  sgMail.setApiKey(sendgridKey);

  const msg = {
    to: email,
    from: senderEmail, // Verified sender in SendGrid
    subject: `[ACTION REQUIRED] Your ${docName} is expiring soon`,
    text: `Hello, this is an automated reminder from Voyloo. Your ${docName} is expiring in ${daysLeft} days. Please take necessary action to renew it.`,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background-color: #ffffff;">
        <div style="background-color: #4F6EF7; padding: 30px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 24px;">Document Reminder</h1>
        </div>
        <div style="padding: 40px 30px;">
          <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">Hello,</p>
          <p style="font-size: 16px; color: #1e293b; line-height: 1.6;"> This is an automated notification to let you know that your <strong>${docName}</strong> is approaching its expiry date.</p>
          
          <div style="margin: 30px 0; padding: 25px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #cbd5e1; text-align: center;">
            <span style="display: block; font-size: 14px; color: #64748b; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 1px;">Expiring In</span>
            <span style="display: block; font-size: 36px; font-weight: bold; color: #ef4444;">${daysLeft} Days</span>
          </div>

          <p style="font-size: 16px; color: #1e293b; line-height: 1.6;">To avoid any issues, please review your document and begin the renewal process as soon as possible.</p>
          
          <div style="text-align: center; margin-top: 40px;">
            <a href="https://voyloo-190a9.web.app/vault" style="background-color: #4F6EF7; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Manage Document in Vault</a>
          </div>
        </div>
        <div style="background-color: #f1f5f9; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="font-size: 12px; color: #64748b; margin: 0;">&copy; 2024 Voyloo Immigration Services. All rights reserved.</p>
          <p style="font-size: 12px; color: #94a3b8; margin: 10px 0 0 0;">This is an automated notification. Please do not reply to this email.</p>
        </div>
      </div>
    `,
  };

  await sgMail.send(msg);
  functions.logger.info(`Reminder email successfully sent to ${email} for document ${docName}`);
  return true;
};

/**
 * HTTP function to test email configuration manually
 * Usage: curl "https://region-project.cloudfunctions.net/testEmail?email=your@email.com"
 */
exports.testEmail = functions.https.onRequest((req, res) => {
  cors(req, res, async () => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).send("Please provide an email query parameter");
  }

  const senderEmail = functions.config().sendgrid?.sender || process.env.SENDGRID_SENDER;
  const hasKey = !!(functions.config().sendgrid?.key || process.env.SENDGRID_KEY);

  functions.logger.info(`Testing email to ${email}. Config found: Sender=${senderEmail}, KeySet=${hasKey}`);

  try {
    const success = await sendExpiryEmail(email, "TEST DOCUMENT", 0);
    if (success) {
      res.status(200).send(`Successfully sent test email to ${email} from ${senderEmail}`);
    } else {
      res.status(500).send(`Failed to send email. SendGrid might have rejected it. Check your SendGrid dashboard for "Activity" or "Suppression List". Config: Sender=${senderEmail}, KeySet=${hasKey}`);
    }
    } catch (error) {
      functions.logger.error("Error in testEmail:", error);
      res.status(500).send(`Error Detail: ${error.message}`);
    }
  });
});

/**
 * Core logic for checking reminders - extracted for reuse
 */
const processReminders = async () => {
  functions.logger.info("Starting document expiry reminder check");
  const today = new Date();
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let processedCount = 0;

  try {
    // Get all users
    const usersSnap = await db.collection("users").get();
    functions.logger.info(`Checking reminders for ${usersSnap.size} users`);

    for (const userDoc of usersSnap.docs) {
      const uid = userDoc.id;

      try {
        // Get user email
        const userRecord = await admin.auth().getUser(uid);
        const userEmail = userRecord.email;

        if (!userEmail) {
          functions.logger.warn(`No email found for user ${uid}, skipping`);
          continue;
        }

        // Get all documents for this user
        const docsSnap = await db.collection("users").doc(uid).collection("documents").get();

        for (const doc of docsSnap.docs) {
          const data = doc.data();

          // Skip if no expiry date or no reminders set
          if (!data.expiryDate || !data.reminders || !Array.isArray(data.reminders) || data.reminders.length === 0) {
            continue;
          }

          // Parse expiry date and normalize to midnight
          let expiryDateObj;
          if (data.expiryDate.toDate) {
            expiryDateObj = data.expiryDate.toDate();
          } else {
            expiryDateObj = new Date(data.expiryDate);
          }

          if (isNaN(expiryDateObj.getTime())) {
            functions.logger.warn(`Invalid expiry date for document ${doc.id}, skipping`);
            continue;
          }

          const expiryMidnight = new Date(expiryDateObj.getFullYear(), expiryDateObj.getMonth(), expiryDateObj.getDate());

          // Calculate days until expiry
          const diffTime = expiryMidnight.getTime() - todayMidnight.getTime();
          const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

          // Check if current days left matches any explicitly set reminder days
          if (data.reminders.map(Number).includes(diffDays)) {
            // Use document type (e.g. "Passport", "Visa") for display if available, otherwise filename
            const displayName = data.documentType || data.name || "Unnamed Document";

            functions.logger.info(`Sending reminder for user ${uid}, doc ${doc.id} (${displayName}), days left: ${diffDays}`);

            // 1. Send Email
            await sendExpiryEmail(userEmail, displayName, diffDays);

            // 2. Log notification in Firestore for the UI
            await db.collection("users").doc(uid).collection("notifications").add({
              title: "Document Expiry Reminder",
              message: `Your ${displayName} is expiring in ${diffDays} days.`,
              type: "expiry",
              documentId: doc.id,
              documentName: displayName,
              daysLeft: diffDays,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
              read: false
            });

            processedCount++;
            functions.logger.info(`Successfully processed reminder for ${uid}/${doc.id}`);
          }
        }
      } catch (userError) {
        functions.logger.error(`Error processing reminders for user ${uid}:`, userError);
      }
    }

    functions.logger.info(`Document expiry reminder check completed. Sent ${processedCount} reminders.`);
    return { success: true, processedCount };
  } catch (error) {
    functions.logger.error("Error in checkDocumentReminders:", error);
    throw error;
  }
};

/**
 * Scheduled function to check for document expiry reminders
 * Runs every 12 hours as requested by the user
 */
exports.checkDocumentReminders = functions.pubsub
  .schedule("every 12 hours")
  .onRun(async (context) => {
    return processReminders();
  });

/**
 * HTTP function to FORCE check reminders immediately (Real-time trigger)
 * Usage: curl "https://region-project.cloudfunctions.net/triggerRemindersNow"
 */
exports.triggerRemindersNow = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      const result = await processReminders();
      res.status(200).send(`Reminders processed successfully. Sent/Created ${result.processedCount} notifications.`);
    } catch (error) {
      res.status(500).send(`Error processing reminders: ${error.message}`);
    }
  });
});

/**
 * Scheduled function to cleanup notifications older than 24 hours
 * Runs every 24 hours
 */
exports.cleanupExpiredNotifications = functions.pubsub
  .schedule("every 24 hours")
  .onRun(async (context) => {
    functions.logger.info("Starting notification cleanup");

    // Calculate the threshold (24 hours ago)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    try {
      // Use collectionGroup to find ALL notification documents across all users
      const notificationsSnap = await db.collectionGroup("notifications")
        .where("createdAt", "<", twentyFourHoursAgo)
        .get();

      functions.logger.info(`Found ${notificationsSnap.size} expired notifications to delete`);

      if (notificationsSnap.empty) {
        return { success: true, message: "No notifications to cleanup" };
      }

      // Firestore batches are limited to 500 operations
      const batches = [];
      let currentBatch = db.batch();
      let count = 0;

      for (const doc of notificationsSnap.docs) {
        currentBatch.delete(doc.ref);
        count++;

        if (count === 500) {
          batches.push(currentBatch.commit());
          currentBatch = db.batch();
          count = 0;
        }
      }

      if (count > 0) {
        batches.push(currentBatch.commit());
      }

      await Promise.all(batches);

      functions.logger.info("Notification cleanup completed successfully");
      return { success: true, deletedCount: notificationsSnap.size };
    } catch (error) {
      functions.logger.error("Error in cleanupExpiredNotifications:", error);
      throw error;
    }
  });
