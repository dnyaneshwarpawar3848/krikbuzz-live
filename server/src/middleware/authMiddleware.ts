
import { Request, Response, NextFunction, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma";

// User information attached to authenticated requests
declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                role: UserRole;
            };
        }
    }
}

// Verify JWT Token
export const authenticateToken: RequestHandler = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(401).json({
                message: "Access denied. Token required.",
            });
            return;
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            res.status(401).json({ message: "Invalid token" });
            return;
        }

        const jwtSecret = process.env.JWT_SECRET;

        if (!jwtSecret) {
            throw new Error("JWT_SECRET is not configured");
        }

        const decoded = jwt.verify(token, jwtSecret);

        if (
            typeof decoded === "string" ||
            !decoded.sub ||
            typeof decoded.sub !== "string"
        ) {
            res.status(401).json({
                message: "Invalid token",
            });
            return;
        }

        // Check current user and role from database
        const user = await prisma.user.findUnique({
            where: { id: decoded.sub },
            select: {
                id: true,
                role: true,
            },
        });

        if (!user) {
            res.status(401).json({
                message: "User not found",
            });
            return;
        }

        req.user = {
            id: user.id,
            role: user.role,
        };

        next();
    } catch (error) {
        if (
            error instanceof jwt.JsonWebTokenError ||
            error instanceof jwt.TokenExpiredError
        ) {
            res.status(401).json({
                message: "Invalid or expired token",
            });
            return;
        }

        console.error("Authentication error:", error);

        res.status(500).json({
            message: "Authentication failed",
        });
    }
};

// Check User Role
export const requireRole = (
    ...allowedRoles: UserRole[]
): RequestHandler => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({
                message: "Authentication required",
            });
            return;
        }

        if (!allowedRoles.includes(req.user.role)) {
            res.status(403).json({
                message: "Access forbidden. Insufficient permissions.",
            });
            return;
        }

        next();
    };
};
