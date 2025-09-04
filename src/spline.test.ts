import { describe, it, expect } from 'vitest';
import { CubicSpline, QuadraticSpline } from './spline';

// Helper to check if two points are close enough
const expectPointClose = (p1: number[], p2: number[], precision = 6) => {
    expect(p1.length).toBe(p2.length);
    for (let i = 0; i < p1.length; i++) {
        expect(p1[i]).toBeCloseTo(p2[i], precision);
    }
};

describe('QuadraticSpline', () => {
    const p = [[0, 0], [1, 2], [2, 0]]; // A simple parabola
    const spline = new QuadraticSpline(p);

    it('should initialize correctly', () => {
        expect(spline.p).toEqual(p);
        expect(spline.dimensions).toBe(2);
    });

    it('should evaluate points correctly', () => {
        expectPointClose(spline.evaluate(0) as number[], [0, 0]);
        expectPointClose(spline.evaluate(0.5) as number[], [1, 1]);
        expectPointClose(spline.evaluate(1) as number[], [2, 0]);
    });

    it('should evaluate an array of points', () => {
        const points = spline.evaluate([0, 0.5, 1]) as number[][];
        expectPointClose(points[0], [0, 0]);
        expectPointClose(points[1], [1, 1]);
        expectPointClose(points[2], [2, 0]);
    });

    it('should find maxima/minima t-values', () => {
        const roots = spline.curveMaximaMinimaT();
        // x'(t) = 2, never zero.
        expect(roots[0].length).toBe(0); 
        // y'(t) = -4t + 2 = 0 -> t = 0.5
        expect(roots[1].length).toBe(1);
        expect(roots[1][0]).toBeCloseTo(0.5);
    });

    it('should calculate extents (bounding box) correctly', () => {
        const extents = spline.extents();
        expect(extents).not.toBeNull();
        // Min should be [0, 0]
        expectPointClose(extents![0], [0, 0]);
        // Max should be at t=1 for x (2) and t=0.5 for y (1) -> [2, 1]
        expectPointClose(extents![1], [2, 1]);
    });

    it('should handle a 3D quadratic spline', () => {
        const p3d = [[0, 0, 0], [1, 1, 2], [2, 0, 0]];
        const spline3d = new QuadraticSpline(p3d);
        expect(spline3d.dimensions).toBe(3);
        expectPointClose(spline3d.evaluate(0.5) as number[], [1, 0.5, 1]);
        const extents = spline3d.extents();
        expect(extents).not.toBeNull();
        expectPointClose(extents![0], [0, 0, 0]);
        expectPointClose(extents![1], [2, 0.5, 1]);
    });
});

describe('CubicSpline', () => {
    const p = [[0, 0], [1, 2], [2, -2], [3, 0]]; // An S-shaped curve
    const spline = new CubicSpline(p);

    it('should initialize correctly', () => {
        expect(spline.p).toEqual(p);
        expect(spline.dimensions).toBe(2);
    });

    it('should evaluate points correctly', () => {
        expectPointClose(spline.evaluate(0) as number[], [0, 0]);
        expectPointClose(spline.evaluate(1) as number[], [3, 0]);
        // A known mid-point
        expectPointClose(spline.evaluate(0.5) as number[], [1.5, 0]);
    });

    it('should evaluate an array of points', () => {
        const points = spline.evaluate([0, 0.5, 1]) as number[][];
        expectPointClose(points[0], [0, 0]);
        expectPointClose(points[1], [1.5, 0]);
        expectPointClose(points[2], [3, 0]);
    });
    
    it('should find maxima/minima t-values', () => {
        const roots = spline.curveMaximaMinimaT();
        // x'(t) is always positive for this curve
        expect(roots[0].length).toBe(0);
        // y'(t) has roots at ~0.211 and ~0.789
        expect(roots[1].length).toBe(2);
        // Sort the roots to ensure consistent order.
        const sortedRoots = roots[1].slice().sort((a, b) => a - b);
        expect(sortedRoots[0]).toBeCloseTo(0.21132, 4);
        expect(sortedRoots[1]).toBeCloseTo(0.78867, 4);
    });

    it('should find inflection point t-values', () => {
        const inflections = spline.curveInflectionT();
        // x''(t) is constant, never zero
        expect(inflections[0].length).toBe(0);
        // y''(t) has a root at t = 0.5
        expect(inflections[1].length).toBe(1);
        expect(inflections[1][0]).toBeCloseTo(0.5);
    });

    it('should calculate extents (bounding box) correctly', () => {
        const extents = spline.extents();
        expect(extents).not.toBeNull();
        // From evaluation at t=0, 1, and critical points
        const yMax = (spline.evaluate(0.21132) as number[])[1];
        const yMin = (spline.evaluate(0.78867) as number[])[1];
        expectPointClose(extents![0], [0, yMin]);
        expectPointClose(extents![1], [3, yMax]);
    });
    
    it('should handle a straight line', () => {
        const line = new CubicSpline([[0,0], [1,1], [2,2], [3,3]]);
        expectPointClose(line.evaluate(0.5) as number[], [1.5, 1.5]);
        const extents = line.extents();
        expectPointClose(extents![0], [0,0]);
        expectPointClose(extents![1], [3,3]);
    });
});
