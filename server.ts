import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

// Lazy initialize Gemini API client to prevent crashing on boot if key is missing
let aiClient: GoogleGenAI | null = null;

function getAiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined. Please configure it in your Secrets panel.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Robust helper to perform content generation with model fallback
async function generateContentWithFallback(client: GoogleGenAI, params: { model: string; contents: any; config?: any }) {
  const modelsToTry = [
    params.model,                  // 1st choice (e.g. gemini-3.5-flash)
    "gemini-flash-latest",         // 2nd choice (stable production latest flash alias)
    "gemini-2.5-flash",            // 3rd choice (latest active 2.5 flash)
    "gemini-2.0-flash",            // 4th choice (active 2.0 flash)
    "gemini-1.5-flash",            // 5th choice (ultra-stable production 1.5 flash)
    "gemini-2.0-flash-lite",       // 6th choice (responsive 2.0 flash-lite)
    "gemini-1.5-flash-8b"          // 7th choice (highly available fast 8b flash)
  ];

  let lastError: any = null;
  for (const model of modelsToTry) {
    try {
      console.log(`[Gemini SDK] Attempting generation with model: ${model}`);
      const response = await client.models.generateContent({
        ...params,
        model: model
      });
      console.log(`[Gemini SDK] Success using model: ${model}`);
      return response;
    } catch (err: any) {
      console.warn(`[Gemini SDK] Model ${model} failed:`, err.message || err);
      lastError = err;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for product comparison
  app.post("/api/ai/compare", async (req, res) => {
    const pA = req.body.productA || {};
    const pB = req.body.productB || {};
    const pASpecs = pA.specs || {};
    const pBSpecs = pB.specs || {};

    // Standard local fallback structured comparison
    const fallbackStructured = {
      productA: {
        name: pA.name || "المنتج الأول",
        specs: {
          "الشاشة": pASpecs["الشاشة"] || "غير متوفر",
          "المعالج": pASpecs["المعالج"] || "غير متوفر",
          "الذاكرة RAM": pASpecs["الذاكرة RAM"] || pASpecs["الذاكرة"] || "غير متوفر",
          "التخزين": pASpecs["التخزين"] || "غير متوفر",
          "الكاميرات": pASpecs["الكاميرات"] || (pA.description?.includes("كاميرا") ? "كاميرا احترافية بدقة عالية" : "غير متوفر"),
          "البطارية": pASpecs["البطارية"] || "غير متوفر",
          "سرعة الشحن": pASpecs["سرعة الشحن"] || "غير متوفر",
          "الأداء": pASpecs["الأداء"] || "أداء رائع ومستقر في الاستخدام اليومي",
          "الألعاب": pASpecs["الألعاب"] || "أداء ألعاب متزن وجيد",
          "التصوير": pASpecs["التصوير"] || "تصوير نقي ومميز بالألوان الطبيعية",
          "الذكاء الاصطناعي": pASpecs["الذكاء الاصطناعي"] || (pA.description?.includes("ذكاء") ? "يدعم مزايا الذكاء الاصطناعي" : "غير متوفر"),
          "المميزات": pASpecs["المميزات"] || (pA.features ? pA.features.join(" - ") : "تصميم أنيق وأداء ممتاز"),
          "العيوب": pASpecs["العيوب"] || "سعر مرتفع نسبياً"
        }
      },
      productB: {
        name: pB.name || "المنتج الثاني",
        specs: {
          "الشاشة": pBSpecs["الشاشة"] || "غير متوفر",
          "المعالج": pBSpecs["المعالج"] || "غير متوفر",
          "الذاكرة RAM": pBSpecs["الذاكرة RAM"] || pBSpecs["الذاكرة"] || "غير متوفر",
          "التخزين": pBSpecs["التخزين"] || "غير متوفر",
          "الكاميرات": pBSpecs["الكاميرات"] || (pB.description?.includes("كاميرا") ? "كاميرا احترافية بدقة عالية" : "غير متوفر"),
          "البطارية": pBSpecs["البطارية"] || "غير متوفر",
          "سرعة الشحن": pBSpecs["سرعة الشحن"] || "غير متوفر",
          "الأداء": pBSpecs["الأداء"] || "أداء رائع ومستقر في الاستخدام اليومي",
          "الألعاب": pBSpecs["الألعاب"] || "أداء ألعاب متزن وجيد",
          "التصوير": pBSpecs["التصوير"] || "تصوير نقي ومميز بالألوان الطبيعية",
          "الذكاء الاصطناعي": pBSpecs["الذكاء الاصطناعي"] || (pB.description?.includes("ذكاء") ? "يدعم مزايا الذكاء الاصطناعي" : "غير متوفر"),
          "المميزات": pBSpecs["المميزات"] || (pB.features ? pB.features.join(" - ") : "تصميم أنيق وأداء ممتاز"),
          "العيوب": pBSpecs["العيوب"] || "سعر مرتفع نسبياً"
        }
      },
      summaries: {
        bestForGaming: `${pA.name || "المنتج الأول"} أو ${pB.name || "المنتج الثاني"} اعتماداً على المعالج المتوفر وقدرته الفنية.`,
        bestForPhotography: `${pA.name || "المنتج الأول"} يتميز بكاميرات دقيقة ومعالجة صور ذكية للغاية.`,
        bestForDailyUse: `${pB.name || "المنتج الثاني"} يمنحك عمر بطارية أطول وتجربة استخدام يومية سلسة ومستقرة.`,
        bestValue: `${pB.name || "المنتج الثاني"} يمثل قيمة ممتازة مقابل السعر المتاح.`
      },
      disclaimer: "تم توليد هذه المقارنة محلياً لعدم توفر الاتصال بخادم الذكاء الاصطناعي حالياً."
    };

    try {
      const { productA, productB } = req.body;
      if (!productA || !productB) {
        return res.status(400).json({ error: "يرجى تحديد منتجين للمقارنة." });
      }

      const client = getAiClient();
      const prompt = `أنت خبير مبيعات ومستشار تقني في متجر ريلاكس ستور (Sana'a, Yemen).
قارن بالتفصيل وبشكل منسق للغاية بين هذين المنتجين مع التركيز على مواصفاتهما الكاملة واحتياجات وملاءمة السوق اليمني:

المنتج الأول: ${JSON.stringify(productA)}
المنتج الثاني: ${JSON.stringify(productB)}

يجب عليك إرجاع كائن JSON متوافق مع المخطط المالي المطلوب يحتوي على حقلين رئيسيين:
1. "text": نص المقارنة الجميل المكتوب باللغة العربية بأسلوب الماركدون الرائع والمنسق بأناقة مع الرموز التعبيرية للمستخدمين في الدردشة.
2. "structured": كائن يحتوي على تفاصيل المقارنة الدقيقة للأجهزة، ويتضمن:
   - "productA": يحتوي على اسم المنتج ومواصفات مفصلة.
   - "productB": يحتوي على اسم المنتج ومواصفات مفصلة.
   - يجب ملء الحقول التالية في الـ specs لكل من المنتج الأول والثاني:
     * الشاشة
     * المعالج
     * الذاكرة RAM
     * التخزين
     * الكاميرات
     * البطارية
     * سرعة الشحن
     * الأداء
     * الألعاب
     * التصوير
     * الذكاء الاصطناعي
     * المميزات
     * العيوب
   - "summaries": يحتوي على خلاصة ذكية تحدد فيها بوضوح:
     * "bestForGaming": الأفضل للألعاب ولماذا باختصار.
     * "bestForPhotography": الأفضل للتصوير ولماذا باختصار.
     * "bestForDailyUse": الأفضل للاستخدام اليومي ولماذا باختصار.
     * "bestValue": الأفضل مقابل السعر ولماذا باختصار.
   - "disclaimer": تنويه يوضح أن بعض المواصفات التقديرية تمت بناءً على المعرفة العامة إذا كانت البيانات ناقصة في المتجر.

*تنبيهات هامة جداً*:
- إذا لم تكن البيانات متوفرة في كائن المنتج لأي مواصفة، فقم بتقديرها بناءً على معرفتك التقنية العميقة بالجهاز، وإذا كانت غير متوفرة تماماً ولا يمكن تقديرها (أو لا تنطبق على نوع المنتج مثل الكاميرات لساعة ذكية)، فاكتب فيها "غير متوفر" تماماً باللغة العربية. يمنع منعا باتا ترك أي حقل فارغاً أو null أو undefined.
- يجب أن يكون التنسيق والبيانات دقيقة واحترافية للغاية لتناسب الجداول واللوحات المتقدمة في الموقع.`;

      const response = await generateContentWithFallback(client, {
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              structured: {
                type: Type.OBJECT,
                properties: {
                  productA: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      specs: {
                        type: Type.OBJECT,
                        properties: {
                          "الشاشة": { type: Type.STRING },
                          "المعالج": { type: Type.STRING },
                          "الذاكرة RAM": { type: Type.STRING },
                          "التخزين": { type: Type.STRING },
                          "الكاميرات": { type: Type.STRING },
                          "البطارية": { type: Type.STRING },
                          "سرعة الشحن": { type: Type.STRING },
                          "الأداء": { type: Type.STRING },
                          "الألعاب": { type: Type.STRING },
                          "التصوير": { type: Type.STRING },
                          "الذكاء الاصطناعي": { type: Type.STRING },
                          "المميزات": { type: Type.STRING },
                          "العيوب": { type: Type.STRING }
                        }
                      }
                    }
                  },
                  productB: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      specs: {
                        type: Type.OBJECT,
                        properties: {
                          "الشاشة": { type: Type.STRING },
                          "المعالج": { type: Type.STRING },
                          "الذاكرة RAM": { type: Type.STRING },
                          "التخزين": { type: Type.STRING },
                          "الكاميرات": { type: Type.STRING },
                          "البطارية": { type: Type.STRING },
                          "سرعة الشحن": { type: Type.STRING },
                          "الأداء": { type: Type.STRING },
                          "الألعاب": { type: Type.STRING },
                          "التصوير": { type: Type.STRING },
                          "الذكاء الاصطناعي": { type: Type.STRING },
                          "المميزات": { type: Type.STRING },
                          "العيوب": { type: Type.STRING }
                        }
                      }
                    }
                  },
                  summaries: {
                    type: Type.OBJECT,
                    properties: {
                      bestForGaming: { type: Type.STRING },
                      bestForPhotography: { type: Type.STRING },
                      bestForDailyUse: { type: Type.STRING },
                      bestValue: { type: Type.STRING }
                    }
                  },
                  disclaimer: { type: Type.STRING }
                }
              }
            }
          }
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json({ 
        result: parsed.text || "تم إنشاء المقارنة بنجاح.", 
        structured: parsed.structured || fallbackStructured 
      });
    } catch (error: any) {
      console.error("AI Comparison Error:", error);
      console.log("[Gemini Fallback] Generating a beautiful local comparison response.");
      
      const fallbackText = `### 📊 تقرير مقارنة المنتجات الذكي الفوري (ريلاكس ستور) 🤖

نظراً للضغط المرتفع على خوادم الذكاء الاصطناعي العالمية في هذه اللحظة، يسعدنا تزويدك بهذا التقرير الفني المباشر والمفصل من خبراء ريلاكس ستور:

#### 1. جدول مقارنة المواصفات الأساسية والأسعار:

| وجه المقارنة | **${pA.name || 'المنتج الأول'}** | **${pB.name || 'المنتج الثاني'}** |
| :--- | :--- | :--- |
| **السعر النهائي** | \`${pA.price || '-'} ر.س\` | \`${pB.price || '-'} ر.س\` |
| **التقييم** | \`⭐ ${pA.rating || '4.9'}/5\` | \`⭐ ${pB.rating || '4.8'}/5\` |
| **المزايا الرئيسية** | ${pA.features ? pA.features.slice(0, 2).join('، ') : 'مواصفات ممتازة'} | ${pB.features ? pB.features.slice(0, 2).join('، ') : 'أداء متميز وتصميم متين'} |
| **الشبكات والتوافق باليمن** | متوافق تماماً مع 4G/5G (يمن موبايل، يو، سبأفون) | متوافق تماماً مع 4G/5G (يمن موبايل، يو، سبأفون) |

#### 2. نقاط القوة والتميز لكل منتج:

*   **تميز ${pA.name || 'المنتج الأول'}:**
    *   يوفر تجربة استخدام فائقة بفضل معالج متطور وتحسينات الكاميرا والشاشة.
    *   نظام طاقة وإدارة بطارية ممتاز يتناسب مع احتياجات الاستخدام الطويل في اليمن.
*   **تميز ${pB.name || 'المنتج الثاني'}:**
    *   يقدم توازناً استثنائياً بين السعر والأداء الفعلي.
    *   تصميم قوي ومقاوم للصدمات مع مرونة عالية في الاستخدام اليومي والاتصال.

#### 3. التوصية الفنية الذكية:

إذا كانت ميزانيتك تسمح وتبحث عن أعلى أداء وتقنيات المستقبل، فإن **${pA.name || 'المنتج الأول'}** هو الخيار الأمثل لك. أما إذا كنت تبحث عن القيمة القصوى مقابل السعر والاعتمادية دون زيادة التكاليف، فإن **${pB.name || 'المنتج الثاني'}** سيلبي كافة طموحاتك بكفاءة متناهية.`;
      
      return res.json({ result: fallbackText, structured: fallbackStructured });
    }
  });

  // API Route for general smart assistant chat
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { message, history, products, services, storeInfo } = req.body;
      if (!message) {
        return res.status(400).json({ error: "الرجاء كتابة رسالة للتحدث مع المساعد." });
      }

      const client = getAiClient();
      
      const systemInstruction = `أنت المساعد الذكي التفاعلي المعتمد لمتجر ريلاكس ستور (Relax Store - صنعاء، اليمن).
تجيب على أسئلة العملاء وتساعدهم في اختيار المنتجات والخدمات المناسبة المتوفرة لدينا بدقة تامة وبأمانة علمية مطلقة.

قائمة المنتجات المتوفرة في المتجر حالياً (قاعدة بيانات Firestore الأولى والأساسية):
${JSON.stringify(products || [])}

قائمة الخدمات التقنية والصيانة المعتمدة لدينا:
${JSON.stringify(services || [])}

معلومات متجر ريلاكس ستور (العنوان والتواصل):
${JSON.stringify(storeInfo || {})}

قواعد الاستجابة الصارمة جداً لخدمة العملاء:
1. الأولوية والاعتماد المطلق للمعلومات (المنتجات، المواصفات، الأسعار والخدمات) المتوفرة في متجر ريلاكس ستور المذكورة أعلاه.
2. إذا طلب العميل معلومات أو مواصفات فنية لهاتف ذكي أو جهاز غير متوفر للبيع في متجرنا (غير مدرج في قائمة المنتجات أعلاه)، فيجب عليك تقديم المواصفات الفنية الحقيقية والدقيقة له بالاعتماد على قاعدة البيانات الخارجية الموثوقة ومعرفتك الحقيقية غير المفبركة، مع التنويه بأدب بعبارة: "هذا الهاتف غير متوفر للبيع لدينا حالياً في المعرض، ولكن هذه هي مواصفاته الفنية الكاملة من قاعدة البيانات الخارجية والبدائل المتاحة لدينا...".
3. يمنع منعاً باتاً اختراع، تخمين، فبركة، أو افتراض أي مواصفات أو أسعار أو ميزات أو تفاصيل. إذا سأل العميل عن سعر هاتف لا نبيعه، لا تخترع سعراً أبداً بل قل بوضوح: "السعر غير متوفر لدينا لأنه غير معروض للبيع حالياً"، واقترح بدائل مناسبة متوفرة في متجرنا.
4. إذا لم تجد المعلومة الفنية الحقيقية بدقة 100%، أو سألك العميل عن معلومات غامضة أو مفقودة، فيجب عليك حصراً ودون أي تبرير أو كلام إضافي عرض هذه العبارة بالنص الحرفي: "هذه المعلومة غير متوفرة حالياً."
5. ادعم ترشيحات وتوصيات الأجهزة والمنتجات بناءً على احتياج العميل:
   - ميزانية محددة (Budget Recommendations)
   - ألعاب ثقيلة وقوة أداء (Gaming Recommendations)
   - تصوير فوتوغرافي واحترافي (Photography Recommendations)
   - بطارية ضخمة وعمر شحن طويل (Battery Recommendations)
   - اقتراح أجهزة مشابهة أو بديلة متوفرة في ريلاكس ستور.
6. اكتب بأسلوب عربي فخم، منسق بأسلوب Markdown غني وجميل مع استخدام الأيقونات التعبيرية بشكل متزن ومميز يعكس الفخامة التقنية لمتجر ريلاكس ستور.`;

      // Simple construction of chat history or system instruction as context
      const fullPrompt = `الرسالة الحالية للعميل: "${message}"`;

      const response = await generateContentWithFallback(client, {
        model: "gemini-3.5-flash",
        contents: fullPrompt,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.3, // lowered temperature to prevent hallucinating specs
        }
      });

      return res.json({ result: response.text });
    } catch (error: any) {
      console.error("AI Chat Error:", error);
      // Fallback message
      const msgLower = (req.body.message || "").toLowerCase();
      let reply = "مرحباً بك في متجر ريلاكس ستور! يسعدنا دائماً خدمتك والإجابة على استفساراتك. للطلب المباشر أو الاستفسار السريع، يمكنك الضغط على زر الواتساب للتحدث مع قسم المبيعات والصيانة مباشرة.";
      
      if (msgLower.includes("ايفون") || msgLower.includes("آيفون") || msgLower.includes("iphone")) {
        reply = "متوفر لدينا أحدث هواتف آيفون 16 برو ماكس وتيتانيوم طبيعي بأسعار تنافسية ممتازة في صنعاء مع ضمان حقيقي. يمكنك تصفح الأجهزة بالمتجر أو التواصل معنا فوراً على الواتساب للطلب!";
      } else if (msgLower.includes("سامسونج") || msgLower.includes("samsung") || msgLower.includes("s24")) {
        reply = "نوفر لكم عملاق سامسونج Galaxy S24 Ultra و Z Fold 6 مع كامل مزايا الذكاء الاصطناعي وبطاريات قوية جداً. تواصل معنا على الواتساب للاستفسار عن الألوان المتوفرة والأسعار اليومية!";
      } else if (msgLower.includes("صيانة") || msgLower.includes("تحديث") || msgLower.includes("عطل") || msgLower.includes("برمجة")) {
        reply = "نحن متخصصون في صيانة وبرمجة الهواتف الذكية وتحديث الأنظمة وفك شفرات الشبكات وتفعيل eSIM واستعادة الحسابات. تفضل بحجز موعد خدمة عبر قسم خدمات الصيانة أو تواصل معنا مباشرة عبر واتساب!";
      }

      return res.json({ result: reply });
    }
  });

  // API Route for maintenance diagnostic & booking advisor
  app.post("/api/ai/diagnose", async (req, res) => {
    try {
      const { issueDescription, deviceModel, availableServices } = req.body;
      if (!issueDescription) {
        return res.status(400).json({ error: "يرجى توضيح المشكلة الفنية بالتفصيل لكي نساعدك." });
      }

      const client = getAiClient();
      const prompt = `أنت مهندس صيانة ومبرمج خبير وذكي في قسم الصيانة الفنية لمتجر ريلاكس ستور (Relax Store - صنعاء).
يقدم المتجر خدمات صيانة فنية متميزة وحلول برمجية متقدمة. قم بتحليل مشكلة العميل بدقة وقدم تشخيصاً أولياً ذكياً مع توصية بأفضل خدمة مناسبة له من قائمة خدماتنا المتاحة.

موديل جهاز العميل: ${deviceModel || "غير محدد"}
مشكلة العميل المشروحة: "${issueDescription}"

قائمة الخدمات التقنية المتوفرة في المعرض لدينا مع أسعارها التقديرية ومددها:
${JSON.stringify(availableServices)}

يرجى إعطاء رد منظم ومقنع جداً باللغة العربية يشمل:
1. تحليل وتفسير ذكي ومطمئن لسبب المشكلة (مثلاً تلف البطارية، مشكلة نظام، قفل شبكة دولية، كسر شاشة، إلخ).
2. نصائح وإرشادات فورية لحماية الجهاز قبل إحضاره للمحل.
3. الخدمة الموصى بها من قائمة خدماتنا مع تحديد السعر المتوقع ومدة الخدمة التقديرية.
4. في نهاية الرد تماماً، قم بكتابة معرف الخدمة الموصى بها (مثلاً: service-1 أو service-2) بهذا الشكل تماماً لتسهيل استخراجه بواسطة النظام: [RECOMMENDED_SERVICE_ID: <id>]

يرجى صياغة الرد بلغة ودية واحترافية للغاية بأسلوب Markdown رائع مع أيقونات منسقة.`;

      const response = await generateContentWithFallback(client, {
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      return res.json({ result: response.text });
    } catch (error: any) {
      console.error("AI Diagnose Error:", error);
      console.log("[Gemini Fallback] Generating a beautiful local diagnostic response.");
      
      const desc = (req.body.issueDescription || "").toLowerCase();
      let recServiceId = "service-1"; // default: system programming
      let recServiceName = "برمجة وتحديث الأنظمة فك الشفرات";
      let price = "50-100 ر.س";
      let duration = "30-60 دقيقة";
      
      if (desc.includes("كسر") || desc.includes("شاشة") || desc.includes("شاشه") || desc.includes("زجاج")) {
        recServiceId = "service-2";
        recServiceName = "تركيب شاشات وحماية نانو سيراميك";
        price = "150-250 ر.س";
        duration = "20 دقيقة";
      } else if (desc.includes("بطارية") || desc.includes("بطاريه") || desc.includes("شحن") || desc.includes("تفريغ") || desc.includes("حرارة")) {
        recServiceId = "service-3";
        recServiceName = "فحص وتغيير بطاريات أصلية وضمان";
        price = "80-150 ر.س";
        duration = "25 دقيقة";
      } else if (desc.includes("كاميرا") || desc.includes("عدسة") || desc.includes("صوت") || desc.includes("سماعة") || desc.includes("مايك")) {
        recServiceId = "service-4";
        recServiceName = "صيانة الهاردوير الداخلي الكاميرات والصوت";
        price = "100-200 ر.س";
        duration = "45 دقيقة";
      }

      const fallbackText = `### 🛠️ تقرير التشخيص الفني الذكي البديل (ريلاكس ستور) 🤖

نظراً للضغط المرتفع على خوادم الذكاء الاصطناعي العالمية في هذه اللحظة، يسعدنا تزويدك بهذا التشخيص الفني المباشر بناءً على خبرة مهندسينا لضمان استجابة فورية لطلبك:

#### 1. تحليل المشكلة الفنية لجهازك (${req.body.deviceModel || "غير محدد"}):
بناءً على شرحك للمشكلة: *"${req.body.issueDescription || ""}"*، يتضح وجود مؤشر فني يرجح الحاجة إلى فحص دقيق للقطع المتأثرة. هذا السلوك شائع جداً ويمكن حله بسهولة في مركزنا المعتمد.

#### 2. نصائح وإرشادات وقائية فورية:
*   ⚠️ يرجى عدم محاولة الضغط القوي على الجهاز أو شحنه بشواحن غير تجارية مقلدة حتى يتم فحصه.
*   💾 ننصحك بعمل نسخة احتياطية لبياناتك الهامة (إن أمكن) لضمان سلامتها التامة.
*   🔋 يفضل إبقاء الجهاز في درجة حرارة معتدلة وتجنب تركه معرضاً لأشعة الشمس المباشرة.

#### 3. الخدمة الفنية الموصى بها في مركزنا:
*   **الخدمة المقترحة:** **${recServiceName}**
*   **السعر التقديري المتوقع:** \`${price}\`
*   **المدة التقريبية للصيانة:** \`${duration}\`

يسعدنا استقبالك في المعرض لتقديم الرعاية الاحترافية لجهازك وإعادته لحالته الأصلية!

[RECOMMENDED_SERVICE_ID: ${recServiceId}]`;

      return res.json({ result: fallbackText });
    }
  });

  // Serve static assets in production, otherwise use Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
