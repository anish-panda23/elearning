const Course = require("../../models/Course");
const Review = require("../../models/Review");
const StudentCourses = require("../../models/StudentCourses");
const { searchCoursesElastic } = require("../../helpers/elasticsearch");
const { getCached, setCached } = require("../../helpers/redis");

const COURSE_LIST_CACHE_PREFIX = "courses:list:";
const COURSE_LIST_TTL_SECONDS = 300;

// Read-through Redis cache keyed by the query string; invalidated when a course changes.
const getAllStudentViewCourses = async (req, res) => {
  const key = COURSE_LIST_CACHE_PREFIX + JSON.stringify(req.query);
  const cached = await getCached(key);
  if (cached) {
    res.set("X-Cache", "HIT");
    return res.status(200).json(cached);
  }

  res.set("X-Cache", "MISS");
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200 && body?.success) {
      setCached(key, body, COURSE_LIST_TTL_SECONDS);
    }
    return originalJson(body);
  };
  return fetchStudentViewCourses(req, res);
};

// Price buckets offered as checkboxes; a course matches if it falls in any selected bucket
const PRICE_RANGES = {
  free: (p) => p === 0,
  "under-20": (p) => p > 0 && p < 20,
  "20-50": (p) => p >= 20 && p <= 50,
  "over-50": (p) => p > 50,
};

const FACET_FIELDS = ["category", "level", "primaryLanguage", "price"];

const SORTERS = {
  "price-lowtohigh": (a, b) => a.pricing - b.pricing,
  "price-hightolow": (a, b) => b.pricing - a.pricing,
  "title-atoz": (a, b) => String(a.title).localeCompare(String(b.title)),
  "title-ztoa": (a, b) => String(b.title).localeCompare(String(a.title)),
  popular: (a, b) => b.studentCount - a.studentCount,
  newest: (a, b) => String(b._id).localeCompare(String(a._id)), // ObjectIds grow over time
  rating: (a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount,
};

const toList = (value) =>
  String(value || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Does a course pass the selected options of one filter section? (no selection = pass)
const matchesSection = (course, field, selected) => {
  if (!selected.length) return true;
  if (field === "price") return selected.some((id) => PRICE_RANGES[id]?.(course.pricing));
  return selected.includes(course[field]);
};

// Courses that match the search text, ignoring filters. Elasticsearch ranks by relevance
// (typos allowed); when it is offline or finds nothing, a case-insensitive title match is used.
const findSearchCandidates = async (q) => {
  if (!q) return { courses: await Course.find().lean(), relevance: null };

  const esHits = await searchCoursesElastic(q, {});
  if (esHits?.length) {
    const ids = esHits.map((hit) => String(hit._id));
    const courses = await Course.find({ _id: { $in: ids } }).lean();
    return { courses, relevance: new Map(ids.map((id, rank) => [id, rank])) };
  }
  const courses = await Course.find({ title: { $regex: escapeRegex(q), $options: "i" } }).lean();
  return { courses, relevance: null };
};

const fetchStudentViewCourses = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 100);
    const selected = Object.fromEntries(FACET_FIELDS.map((field) => [field, toList(req.query[field])]));
    const sortBy = req.query.sortBy || "popular";

    const { courses, relevance } = await findSearchCandidates(q);

    // Average rating per course, for the cards and the "Top rated" sort
    const ratings = await Review.aggregate([
      { $match: { courseId: { $in: courses.map((c) => String(c._id)) } } },
      { $group: { _id: "$courseId", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    const ratingById = new Map(ratings.map((r) => [r._id, r]));

    const enriched = courses.map((course) => {
      const rating = ratingById.get(String(course._id));
      return {
        ...course,
        pricing: Number(course.pricing) || 0,
        studentCount: course.students?.length || 0,
        averageRating: rating ? Math.round(rating.average * 10) / 10 : 0,
        reviewCount: rating?.count || 0,
      };
    });

    const passesAllExcept = (course, skip) =>
      FACET_FIELDS.every((field) => field === skip || matchesSection(course, field, selected[field]));

    // Counts per option, computed with every OTHER section's filters applied ("disjunctive" facets):
    // ticking "Beginner" must not hide how many "Advanced" courses exist.
    const facets = Object.fromEntries(
      FACET_FIELDS.map((field) => {
        const counts = {};
        for (const course of enriched) {
          if (!passesAllExcept(course, field)) continue;
          const keys =
            field === "price"
              ? Object.keys(PRICE_RANGES).filter((id) => PRICE_RANGES[id](course.pricing))
              : [course[field]];
          keys.filter(Boolean).forEach((key) => (counts[key] = (counts[key] || 0) + 1));
        }
        return [field, counts];
      })
    );

    const results = enriched.filter((course) => passesAllExcept(course, null));

    if (sortBy === "relevance" && relevance) {
      results.sort((a, b) => relevance.get(String(a._id)) - relevance.get(String(b._id)));
    } else {
      results.sort(SORTERS[sortBy] || SORTERS.popular);
    }

    // Lists don't need every student's name and email; send only the count
    const data = results.map(({ students, ...course }) => course);

    res.status(200).json({
      success: true,
      source: relevance ? "elasticsearch" : "mongodb",
      total: data.length,
      facets,
      data,
    });
  } catch (e) {
    console.log(e);
    res.status(500).json({
      success: false,
      message: "Some error occured!",
    });
  }
};

const getStudentViewCourseDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const courseDetails = await Course.findById(id);

    if (!courseDetails) {
      return res.status(404).json({
        success: false,
        message: "No course details found",
        data: null,
      });
    }

    res.status(200).json({
      success: true,
      data: courseDetails,
    });
  } catch (e) {
    console.log(e);
    res.status(500).json({
      success: false,
      message: "Some error occured!",
    });
  }
};

const checkCoursePurchaseInfo = async (req, res) => {
  try {
    const { id, studentId } = req.params;
    const studentCourses = await StudentCourses.findOne({
      userId: studentId,
    });
    const purchased =
      studentCourses?.courses?.some((item) => item.courseId === id) || false;

    res.status(200).json({
      success: true,
      data: purchased,
    });
  } catch (e) {
    console.log(e);
    res.status(500).json({
      success: false,
      message: "Some error occurred! Please check.",
    });
  }
};

module.exports = {
  getAllStudentViewCourses,
  getStudentViewCourseDetails,
  checkCoursePurchaseInfo,
};
