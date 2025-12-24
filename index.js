require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// Serve static images from public/images folder
app.use("/images", express.static(path.join(__dirname, "public/images")));

// Map categories to local image paths (relative to server root /images folder)
const fallbackImagesByCategory = {
  arrival: "/images/arrival.jpg",
  culture: "/images/culture.jpg",
  adventure: "/images/adventure.jpg",
  shopping: "/images/shopping.jpg",
  food: "/images/food.jpg",
  relaxation: "/images/relaxation.webp",
  wildlife: "/images/wildlife.webp",
  history: "/images/history.jpg",
  nightlife: "/images/nightlife.jpg",
 departure: "/images/departure.jpg",
  hotel: "/images/hotel.jpg",
  museum: "/images/museum.jpg",
  nature: "/images/nature.jpg",
  sport: "/images/sport.jpg",
  historical: "/images/historical.jpg",
  community: "/images/community.jpg",
  transport: "/images/transport.webp",
  festival: "/images/festival.jpg",
  education: "/images/education.jpg",
};

// Assign fallback images based on the category field returned by AI
function addFallbackImages(plan) {
  if (!plan.days || !Array.isArray(plan.days)) return plan;

  plan.days = plan.days.map((day, index) => {
    // Use AI-provided image if present and non-empty
    if (!day.image || day.image.trim() === "") {
      // Use category to get fallback image, else default to 'adventure'
      const fallbackImage = fallbackImagesByCategory[day.category] || fallbackImagesByCategory["adventure"];
      day.image = fallbackImage;
    }
    return day;
  });

  return plan;
}

// Dummy fallback plan with local images for when AI fails
function generateDummyItinerary(city, duration) {
  const sampleDays = [
    {
      day: 1,
      title: "Arrival & Local Walk",
      activities: ["Check-in", "Explore streets", "Dinner"],
      category: "arrival",
      image: fallbackImagesByCategory.arrival,
    },
    {
      day: 2,
      title: "Culture Day",
      activities: [`Visit a museum in ${city}`, "Try local food", "Cultural show"],
      category: "culture",
      image: fallbackImagesByCategory.culture,
    },
    {
      day: 3,
      title: "Adventure",
      activities: ["Hike or beach", "Lunch", "Relaxation"],
      category: "adventure",
      image: fallbackImagesByCategory.adventure,
    },
    {
      day: 4,
      title: "Shopping",
      activities: ["Market visit", "Buy souvenirs", "Rooftop dinner"],
      category: "shopping",
      image: fallbackImagesByCategory.shopping,
    },
    {
      day: 5,
      title: "Departure",
      activities: ["Check-out", "Farewell breakfast", "Airport transfer"],
      category: "departure",
      image: fallbackImagesByCategory.departure,
    }
  ];

  const days = [];
  for (let i = 0; i < duration; i++) {
    const baseDay = sampleDays[i % sampleDays.length];
    days.push({
      day: i + 1,
      title: baseDay.title,
      activities: baseDay.activities,
      category: baseDay.category,
      image: baseDay.image,
    });
  }

  return {
    title: `Trip to ${city} for ${duration} Days`,
    days,
  };
}

app.get("/", (req, res) => {
  res.send("✅ Backend is live!");
});


// POST /api/ai-plan
app.post("/api/ai-plan", async (req, res) => {
  try {
    const {
      country,
      city,
      departureDate,
      returnDate,
      tripType,
      interests,
      budget,
      duration
    } = req.body;

    if (!country || !city || !departureDate || !returnDate || !duration) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const prompt = `Create a ${duration}-day travel itinerary for a trip to ${city}, ${country}.

Dates: ${departureDate} to ${returnDate}
Interests: ${interests?.join(", ") || "General"}
Trip type: ${tripType || "Leisure"}
Budget: ${budget || "Moderate"}

Each day must include the following fields:
- "day": the day number (1, 2, 3...)
- "title": a short summary of the day
- "activities": 3 to 5 specific activities
- "category": one of the following categories (choose the best fitting category for the day's main theme):
  ["hotel", "museum", "nature", "sport", "shopping", "culture", "food", "relaxation", "adventure", "historical", "community", "transport", "departure", "festival", "nightlife", "education"]
- "image": "" (empty string, you can ignore this field)

Return ONLY raw JSON structured like this:
{
  "title": "Trip to ${city}",
  "days": [
    {
      "day": 1,
      "title": "Arrival and Check-in",
      "activities": ["Visit X", "Do Y", "Try Z"],
      "category": "hotel",
      "image": ""
    },
    ...
    {
      "day": ${duration},
      "title": "Departure",
      "activities": ["Final activity", "Pack up"],
      "category": "departure",
      "image": ""
    }
  ]
}

IMPORTANT: Do NOT include explanations or markdown. Respond with pure JSON only.
`;

    let reply;

    try {
      const response = await axios.post(
        "https://api.cohere.ai/v2/chat",
        {
          model: "command-r-plus-08-2024",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.COHERE_API_KEY}`,
            "Content-Type": "application/json",
          },
        }
      );

      console.log("🧪 Full API Response:\n", response.data);

      // Extract the text content of the first message object inside the array
      reply = response?.data?.message?.content?.[0]?.text;

      console.log("🔎 AI Raw Reply:\n", reply);

    } catch (apiErr) {
      console.error("❌ Cohere API Error:\n", apiErr.response?.data || apiErr.message);
    }

    let parsedPlan;
    try {
      parsedPlan = JSON.parse(reply);
      // Assign fallback images by category since AI image field is empty or ignored
      parsedPlan = addFallbackImages(parsedPlan);
    } catch (err) {
      console.warn("❗ Could not parse AI reply. Using dummy data.");
      parsedPlan = generateDummyItinerary(city, duration);
    }

    res.json(parsedPlan);
  } catch (err) {
    console.error("❌ AI fetch failed. Using fallback data:", err.message);
    const dummy = generateDummyItinerary(req.body.city, req.body.duration || 5);
    res.json(dummy);
  }
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
