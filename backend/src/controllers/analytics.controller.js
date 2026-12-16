
import {
    queryAnalytics,
    queryTrends,
    getDashboardCharts
} from "../services/analytics.service.js";

// 1. Handle natural-language analytics questions
export const queryAnalyticsController = async (req, res) => {
    try {
        const { question } = req.body;

        if (typeof question !== "string" || !question.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide an analytics question"
            });
        }

        const result = await queryAnalytics(question);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error("Analytics query error:", error);

        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


// 2. Handle sales trends
export const queryTrendsController = async (req, res) => {
    try {
        const { period = "THIS_WEEK" } = req.body;

        const result = await queryTrends(period);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error("Analytics trends error:", error);

        return res.status(400).json({
            success: false,
            message: error.message
        });
    }
};


// 3. Handle dashboard chart data
export const getDashboardChartsController = async (req, res) => {
    try {
        const { period = "THIS_WEEK" } = req.body;

        const validPeriods = [
            "TODAY",
            "THIS_WEEK",
            "THIS_MONTH"
        ];

        if (
            typeof period !== "string" ||
            !validPeriods.includes(period)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid period. Use TODAY, THIS_WEEK or THIS_MONTH."
            });
        }

        const result = await getDashboardCharts(period);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error("Dashboard charts error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch dashboard chart data"
        });
    }
};
