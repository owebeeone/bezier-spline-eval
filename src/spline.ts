import { mat3, mat4, vec3, vec4 } from 'gl-matrix';

// Type alias for points, which can be 2D, 3D, etc.
export type Point = number[];

const EPSILON = 1e-6;

/**
 * Solves a quadratic equation ax^2 + bx + c = 0.
 * @returns A tuple of roots found within the given range.
 */
function solveQuadratic(a: number, b: number, c: number, tRange: [number, number] = [0, 1]): readonly number[] {
    if (Math.abs(a) < EPSILON) {
        return solveLinear(b, c, tRange);
    }

    const discriminant = b * b - 4 * a * c;
    if (discriminant < -EPSILON) {
        return []; // No real roots
    }

    const sqrtDiscriminant = Math.sqrt(Math.max(0, discriminant));
    const twoA = 2 * a;

    const roots = [
        (-b + sqrtDiscriminant) / twoA,
        (-b - sqrtDiscriminant) / twoA,
    ];

    return roots.filter(t => t >= tRange[0] - EPSILON && t <= tRange[1] + EPSILON);
}

/**
 * Solves a linear equation ax + b = 0.
 * @returns A tuple with a single root if found within the range.
 */
function solveLinear(a: number, b: number, tRange: [number, number] = [0, 1]): readonly number[] {
    if (Math.abs(a) < EPSILON) {
        return [];
    }
    const t = -b / a;
    if (t >= tRange[0] - EPSILON && t <= tRange[1] + EPSILON) {
        return [t];
    }
    return [];
}

/**
 * Calculates the extents (bounding box) of a set of points.
 * @returns A tuple containing the min and max points, or null if input is empty.
 */
export function getExtents(points: Readonly<Point[]>): [Point, Point] | null {
    if (points.length === 0) {
        return null;
    }
    const dimensions = points[0].length;
    const min = [...points[0]];
    const max = [...points[0]];

    for (let i = 1; i < points.length; i++) {
        for (let d = 0; d < dimensions; d++) {
            min[d] = Math.min(min[d], points[i][d]);
            max[d] = Math.max(max[d], points[i][d]);
        }
    }
    return [min, max];
}

/**
 * A class for evaluating and analyzing a single cubic Bézier curve segment.
 */
export class CubicSpline {
    public readonly p: readonly Point[];
    public readonly dimensions: number;
    public readonly coefs: readonly Point[]; // Polynomial coefficients [A, B, C, D]

    // Basis matrix for converting control points to polynomial coefficients.
    private static readonly BASIS_MATRIX = mat4.fromValues(
        -1,  3, -3, 1,
         3, -6,  3, 0,
        -3,  3,  0, 0,
         1,  0,  0, 0
    );

    constructor(controlPoints: Readonly<Point[]>) {
        if (controlPoints.length !== 4) {
            throw new Error(`CubicSpline requires 4 control points, but received \${controlPoints.length}.`);
        }
        this.p = controlPoints;
        this.dimensions = controlPoints[0].length;
        this.coefs = this.calculateCoefficients();
    }

    private calculateCoefficients(): readonly Point[] {
        const p = this.p;
        const result: Point[] = [];
        for (let d = 0; d < this.dimensions; d++) {
            const pDim = vec4.fromValues(p[0][d], p[1][d], p[2][d], p[3][d]);
            const cDim = vec4.create();
            vec4.transformMat4(cDim, pDim, CubicSpline.BASIS_MATRIX);
            result.push(Array.from(cDim));
        }
        // Transpose from [dim][coef] to [coef][dim] for easier use
        return [
            result.map(dim => dim[0]),
            result.map(dim => dim[1]),
            result.map(dim => dim[2]),
            result.map(dim => dim[3]),
        ];
    }

    /** Evaluates the spline at a single t value. */
    private evaluateSingle(t: number): Point {
        const t2 = t * t;
        const t3 = t2 * t;
        const result: Point = new Array(this.dimensions).fill(0);
        
        // C(t) = A*t^3 + B*t^2 + C*t + D
        for(let d=0; d < this.dimensions; d++) {
            result[d] = this.coefs[0][d] * t3 +
                        this.coefs[1][d] * t2 +
                        this.coefs[2][d] * t  +
                        this.coefs[3][d];
        }
        return result;
    }

    /** Evaluates the spline at one or more t values. */
    evaluate(t: number | readonly number[]): Point | Point[] {
        if (typeof t === 'number') {
            return this.evaluateSingle(t);
        }
        return t.map(val => this.evaluateSingle(val));
    }

    /** Finds t-values of maxima/minima for each dimension. */
    curveMaximaMinimaT(tRange: [number, number] = [0, 1]): Record<number, readonly number[]> {
        const result: Record<number, readonly number[]> = {};
        for (let i = 0; i < this.dimensions; i++) {
            // Derivative of C(t) is 3At^2 + 2Bt + C. Find roots of this quadratic.
            const a = 3 * this.coefs[0][i];
            const b = 2 * this.coefs[1][i];
            const c = 1 * this.coefs[2][i];
            result[i] = solveQuadratic(a, b, c, tRange);
        }
        return result;
    }

    /** Finds t-values of inflection points for each dimension. */
    curveInflectionT(tRange: [number, number] = [0, 1]): Record<number, readonly number[]> {
        const result: Record<number, readonly number[]> = {};
        for (let i = 0; i < this.dimensions; i++) {
            // Second derivative of C(t) is 6At + 2B. Find roots of this linear equation.
            const a = 6 * this.coefs[0][i];
            const b = 2 * this.coefs[1][i];
            result[i] = solveLinear(a, b, tRange);
        }
        return result;
    }

    /** Returns the extreme points of the curve (at t=0, t=1, and all critical points). */
    extremes(): Point[] {
        const roots = this.curveMaximaMinimaT();
        const tValues = new Set<number>([0, 1]);
        Object.values(roots).forEach(v => v.forEach(t => tValues.add(t)));
        
        const validTs = Array.from(tValues)
            .filter(t => t >= 0 - EPSILON && t <= 1 + EPSILON)
            .map(t => Math.max(0, Math.min(1, t)))
            .sort((a, b) => a - b);
            
        return this.evaluate(validTs) as Point[];
    }

    /** Calculates the bounding box of the spline. */
    extents(): [Point, Point] | null {
        const extremes = this.extremes();
        return getExtents(extremes);
    }
}


/**
 * A class for evaluating and analyzing a single quadratic Bézier curve segment.
 */
export class QuadraticSpline {
    public readonly p: readonly Point[];
    public readonly dimensions: number;
    public readonly coefs: readonly Point[]; // Polynomial coefficients [A, B, C]

    // Basis matrix for converting control points to polynomial coefficients.
    private static readonly BASIS_MATRIX = mat3.fromValues(
         1, -2, 1,
        -2,  2, 0,
         1,  0, 0
    );
    
    constructor(controlPoints: Readonly<Point[]>) {
        if (controlPoints.length !== 3) {
            throw new Error(`QuadraticSpline requires 3 control points, but received \${controlPoints.length}.`);
        }
        this.p = controlPoints;
        this.dimensions = controlPoints[0].length;
        this.coefs = this.calculateCoefficients();
    }

    private calculateCoefficients(): readonly Point[] {
        const p = this.p;
        const result: Point[] = [];
        for (let d = 0; d < this.dimensions; d++) {
            const pDim = vec3.fromValues(p[0][d], p[1][d], p[2][d]);
            const cDim = vec3.create();
            vec3.transformMat3(cDim, pDim, QuadraticSpline.BASIS_MATRIX);
            result.push(Array.from(cDim));
        }
        // Transpose from [dim][coef] to [coef][dim]
        return [
            result.map(dim => dim[0]),
            result.map(dim => dim[1]),
            result.map(dim => dim[2]),
        ];
    }
    
    /** Evaluates the spline at a single t value. */
    private evaluateSingle(t: number): Point {
        const t2 = t * t;
        const result: Point = new Array(this.dimensions).fill(0);
        
        // C(t) = A*t^2 + B*t + C
        for(let d=0; d < this.dimensions; d++) {
            result[d] = this.coefs[0][d] * t2 +
                        this.coefs[1][d] * t  +
                        this.coefs[2][d];
        }
        return result;
    }

    /** Evaluates the spline at one or more t values. */
    evaluate(t: number | readonly number[]): Point | Point[] {
        if (typeof t === 'number') {
            return this.evaluateSingle(t);
        }
        return t.map(val => this.evaluateSingle(val));
    }
    
    /** Finds t-values of maxima/minima for each dimension. */
    curveMaximaMinimaT(tRange: [number, number] = [0, 1]): Record<number, readonly number[]> {
        const result: Record<number, readonly number[]> = {};
        for (let i = 0; i < this.dimensions; i++) {
             // Derivative of C(t) is 2At + B. Find roots of this linear equation.
            const a = 2 * this.coefs[0][i];
            const b = 1 * this.coefs[1][i];
            result[i] = solveLinear(a, b, tRange);
        }
        return result;
    }

    /** Returns the extreme points of the curve (at t=0, t=1, and all critical points). */
    extremes(): Point[] {
        const roots = this.curveMaximaMinimaT();
        const tValues = new Set<number>([0, 1]);
        Object.values(roots).forEach(v => v.forEach(t => tValues.add(t)));
        
        const validTs = Array.from(tValues)
            .filter(t => t >= 0 - EPSILON && t <= 1 + EPSILON)
            .map(t => Math.max(0, Math.min(1, t)))
            .sort((a, b) => a - b);
            
        return this.evaluate(validTs) as Point[];
    }

    /** Calculates the bounding box of the spline. */
    extents(): [Point, Point] | null {
        const extremes = this.extremes();
        return getExtents(extremes);
    }
}
