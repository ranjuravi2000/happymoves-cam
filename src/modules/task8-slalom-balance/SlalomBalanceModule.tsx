
import { useEffect, useRef, useState } from 'react';
import {
    Play,
    Pause,
    RotateCcw,
    Fish as FishIcon,
    Activity,
    Snowflake,
    Trophy,
    MoveHorizontal,
} from 'lucide-react';

import { useCamera } from '@/hooks/useCamera';
import { useTracker } from '@/hooks/useTracker';

import {
    CameraBusy,
    CameraErrorOverlay,
    CameraPermissionPrompt,
} from '@/components/camera/CameraOverlays';

import { describeCameraError } from '@/services/camera/errorMessages';
import { describeTrackerError } from '@/services/tracking/errorMessages';

import {
    calculateWeightShift,
    SlalomAnalyticsTracker,
} from './analytics';

import type {
    BalanceAnalytics,
    Fish,
    IceObstacle,
    MovementDirection,
} from './types';

import { INITIAL_ANALYTICS } from './types';

import './slalomBalance.css';

const INITIAL_FISH: Fish[] = [
    { id: 1, x: 25, y: 15, collected: false },
    { id: 2, x: 75, y: -20, collected: false },
    { id: 3, x: 50, y: -55, collected: false },
];

const INITIAL_OBSTACLES: IceObstacle[] = [
    { id: 1, x: 60, y: -40, width: 9, height: 9 },
    { id: 2, x: 25, y: -90, width: 10, height: 10 },
];

export default function SlalomBalanceModule() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const analyticsTrackerRef = useRef(
        new SlalomAnalyticsTracker()
    );

    const gameStatusRef = useRef(false);
    const directionRef = useRef<MovementDirection>('center');
    const penguinXRef = useRef(50);

    const [gameStatus, setGameStatus] = useState<
        'idle' | 'playing' | 'paused' | 'completed'
    >('idle');

    const [score, setScore] = useState(0);
    const [penguinX, setPenguinX] = useState(50);

    const [fish, setFish] = useState<Fish[]>(INITIAL_FISH);
    const [obstacles, setObstacles] = useState<IceObstacle[]>(
        INITIAL_OBSTACLES
    );

    const [direction, setDirection] =
        useState<MovementDirection>('center');

    const [analytics, setAnalytics] =
        useState<BalanceAnalytics>(INITIAL_ANALYTICS);

    const [feedback, setFeedback] = useState(
        'Position yourself so your hips and ankles are visible.'
    );

    const [elapsedTime, setElapsedTime] = useState(0);

    const camera = useCamera(videoRef);

    // Connect to the existing MediaPipe pose tracker
    const tracker = useTracker({
        kind: 'pose',
        videoRef,
        canvasRef,
        enabled: camera.status === 'active',

        onFrame: (frame) => {
            if (!frame.pose || frame.pose.length < 33) {
                return;
            }

            const result = calculateWeightShift(frame.pose);

            if (!result) {
                setFeedback(
                    'Please keep your hips and ankles visible.'
                );
                return;
            }
            console.log('TASK 8 MOVEMENT:', {
                hipMidX: result.hipMidX,
                ankleMidX: result.ankleMidX,
                deltaX: result.deltaX,
                direction: result.direction,
            });
            const smoothed =
                analyticsTrackerRef.current.smoothMovement(
                    result.deltaX
                );

            let currentDirection: MovementDirection = 'center';

            if (smoothed < -0.06) {
                currentDirection = 'left';
            } else if (smoothed > 0.06) {
                currentDirection = 'right';
            }

            directionRef.current = currentDirection;
            setDirection(currentDirection);

            if (gameStatusRef.current) {
                const targetX = Math.max(
                    12,
                    Math.min(88, 50 + smoothed * 250)
                );

                penguinXRef.current =
                    penguinXRef.current +
                    0.2 * (targetX - penguinXRef.current);

                setPenguinX(penguinXRef.current);

                setAnalytics(
                    analyticsTrackerRef.current.update(
                        smoothed,
                        score,
                        16
                    )
                );

                setFeedback(
                    currentDirection === 'left'
                        ? 'Great! Shifting left.'
                        : currentDirection === 'right'
                            ? 'Great! Shifting right.'
                            : 'Keep a comfortable centred position.'
                );
            }
        },
    });

    // Keep the game status available inside callbacks
    useEffect(() => {
        gameStatusRef.current = gameStatus === 'playing';
    }, [gameStatus]);

    // Start camera
    useEffect(() => {
        if (camera.status === 'idle') {
            camera.start();
        }
    }, [camera]);

    // Game animation and collision loop
    useEffect(() => {
        if (gameStatus !== 'playing') {
            return;
        }

        const interval = window.setInterval(() => {
            setElapsedTime((previous) => previous + 0.1);

            // Move fish down the track
            setFish((previous) => {
                let nextFish = previous.map((item) => ({
                    ...item,
                    y: item.y + 1.2,
                }));

                nextFish = nextFish.map((item) => {
                    const isCollision =
                        !item.collected &&
                        item.y > 65 &&
                        item.y < 88 &&
                        Math.abs(item.x - penguinXRef.current) < 12;

                    if (isCollision) {
                        setScore((old) => old + 10);

                        return {
                            ...item,
                            collected: true,
                        };
                    }

                    return item;
                });

                // Add new fish when existing fish leave the track
                if (
                    nextFish.every(
                        (item) => item.y > 110 || item.collected
                    )
                ) {
                    const nextId =
                        Math.max(0, ...nextFish.map((item) => item.id)) + 1;

                    nextFish = [
                        ...nextFish.filter((item) => !item.collected),
                        {
                            id: nextId,
                            x: 15 + Math.random() * 70,
                            y: -15,
                            collected: false,
                        },
                    ];
                }

                return nextFish;
            });

            // Move obstacles down the track
            setObstacles((previous) => {
                let next = previous.map((item) => ({
                    ...item,
                    y: item.y + 1,
                }));

                const hitObstacle = next.some(
                    (item) =>
                        item.y > 65 &&
                        item.y < 88 &&
                        Math.abs(item.x - penguinXRef.current) <
                        item.width + 5
                );

                if (hitObstacle) {
                    setFeedback('Obstacle! Try steering gently.');
                }

                if (next.every((item) => item.y > 110)) {
                    const nextId =
                        Math.max(0, ...next.map((item) => item.id)) + 1;

                    next = [
                        ...next,
                        {
                            id: nextId,
                            x: 15 + Math.random() * 70,
                            y: -25,
                            width: 9,
                            height: 9,
                        },
                    ];
                }

                return next;
            });
        }, 100);

        return () => window.clearInterval(interval);
    }, [gameStatus]);

    // Start game
    const startGame = () => {
        if (camera.status !== 'active') {
            camera.start();
            return;
        }

        if (gameStatus === 'idle' || gameStatus === 'completed') {
            setScore(0);
            setElapsedTime(0);
            setPenguinX(50);
            penguinXRef.current = 50;

            setFish(INITIAL_FISH);
            setObstacles(INITIAL_OBSTACLES);

            analyticsTrackerRef.current.reset();
            setAnalytics(INITIAL_ANALYTICS);
        }

        setGameStatus('playing');
        gameStatusRef.current = true;

        setFeedback('Game started! Shift your weight gently.');
    };

    // Pause game
    const pauseGame = () => {
        setGameStatus('paused');
        gameStatusRef.current = false;
    };

    // Save results and restart
    const resetGame = () => {
        const results = {
            score,
            duration: elapsedTime,
            lateralAmplitude: analytics.lateralAmplitude,
            symmetryScore: analytics.symmetryScore,
            stabilityScore: analytics.stabilityScore,
            completedAt: new Date().toISOString(),
        };

        try {
            const previousResults = JSON.parse(
                localStorage.getItem('task8_results') || '[]'
            );

            const safeResults = Array.isArray(previousResults)
                ? previousResults
                : [];

            localStorage.setItem(
                'task8_results',
                JSON.stringify([...safeResults, results])
            );
        } catch {
            setFeedback('Could not save session results.');
        }

        gameStatusRef.current = false;
        setGameStatus('idle');

        setScore(0);
        setElapsedTime(0);
        setPenguinX(50);
        penguinXRef.current = 50;

        setFish(INITIAL_FISH);
        setObstacles(INITIAL_OBSTACLES);

        analyticsTrackerRef.current.reset();
        setAnalytics(INITIAL_ANALYTICS);

        setFeedback('Session reset. Ready to play!');
    };

    const formatTime = (seconds: number) => {
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = Math.floor(seconds % 60);

        return `${String(minutes).padStart(2, '0')}:${String(
            remainingSeconds
        ).padStart(2, '0')}`;
    };

    return (
        <div className="slalom-container">

            {/* HEADER */}
            <header className="slalom-header">
                <div>
                    <h2>
                        <Snowflake />
                        Toony Penguin Ice Slide
                    </h2>

                    <p>
                        Balance training through interactive weight shifting
                    </p>
                </div>

                <div className="slalom-header-score">
                    <Trophy />
                    <span>{score} Points</span>
                </div>
            </header>

            {/* MAIN GAME LAYOUT */}
            <div className="slalom-layout">

                {/* LEFT SIDE */}
                <section className="slalom-game-panel">

                    <div className="slalom-game-toolbar">
                        <span>
                            {gameStatus === 'playing'
                                ? 'GAME IN PROGRESS'
                                : 'READY TO PLAY'}
                        </span>

                        <span>{formatTime(elapsedTime)}</span>
                    </div>

                    {/* GAME VIEW */}
                    <div className="slalom-game-view">

                        {/* Camera */}
                        <video
                            ref={videoRef}
                            className="slalom-video"
                            playsInline
                            muted
                            autoPlay
                        />

                        <canvas
                            ref={canvasRef}
                            className="slalom-canvas"
                        />

                        {/* Camera overlays */}
                        {camera.status === 'idle' && (
                            <CameraPermissionPrompt
                                onEnable={() => camera.start()}
                            />
                        )}

                        {camera.status === 'starting' && (
                            <CameraBusy label="Starting camera..." />
                        )}

                        {camera.status === 'error' && camera.error && (
                            <CameraErrorOverlay
                                guidance={describeCameraError(camera.error)}
                                onRetry={() => camera.start()}
                            />
                        )}

                        {tracker.status === 'error' && tracker.error && (
                            <CameraErrorOverlay
                                guidance={describeTrackerError(tracker.error)}
                                onRetry={() => tracker.retry()}
                            />
                        )}

                        {/* Game world */}
                        <div className="slalom-track">

                            <div className="slalom-track-line line-left" />
                            <div className="slalom-track-line line-right" />

                            {/* Snow particles */}
                            {Array.from({ length: 25 }).map((_, index) => (
                                <span
                                    key={index}
                                    className="slalom-snow"
                                    style={{
                                        left: `${(index * 37) % 100}%`,
                                        animationDelay: `${(index % 8) * 0.5}s`,
                                    }}
                                />
                            ))}

                            {/* Fish */}
                            {fish
                                .filter((item) => !item.collected)
                                .map((item) => (
                                    <div
                                        key={item.id}
                                        className="slalom-fish"
                                        style={{
                                            left: `${item.x}%`,
                                            top: `${item.y}%`,
                                        }}
                                    >
                                        🐟
                                    </div>
                                ))}

                            {/* Obstacles */}
                            {obstacles.map((item) => (
                                <div
                                    key={item.id}
                                    className="slalom-obstacle"
                                    style={{
                                        left: `${item.x}%`,
                                        top: `${item.y}%`,
                                    }}
                                >
                                    🧊
                                </div>
                            ))}

                            {/* Penguin */}
                            <div
                                className="slalom-penguin"
                                style={{
                                    left: `${penguinX}%`,
                                }}
                            >
                                🐧
                            </div>

                            {/* Feedback */}
                            {gameStatus !== 'playing' && (
                                <div className="slalom-start-overlay">
                                    <div>
                                        <span className="slalom-big-penguin">
                                            🐧
                                        </span>

                                        <h3>
                                            {gameStatus === 'paused'
                                                ? 'Game Paused'
                                                : 'Ready for an Ice Adventure?'}
                                        </h3>

                                        <p>
                                            Shift your body left and right to steer
                                            the penguin!
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Feedback */}
                    <div className="slalom-feedback">
                        <Activity />
                        <span>{feedback}</span>
                    </div>

                    {/* Controls */}
                    <div className="slalom-controls">

                        {gameStatus !== 'playing' ? (
                            <button
                                className="slalom-btn primary"
                                onClick={startGame}
                            >
                                <Play size={18} />
                                {gameStatus === 'paused'
                                    ? 'Resume Game'
                                    : 'Start Game'}
                            </button>
                        ) : (
                            <button
                                className="slalom-btn primary"
                                onClick={pauseGame}
                            >
                                <Pause size={18} />
                                Pause
                            </button>
                        )}

                        <button
                            className="slalom-btn secondary"
                            onClick={resetGame}
                        >
                            <RotateCcw size={18} />
                            Reset
                        </button>
                    </div>

                    {/* Movement indicator */}
                    <div className="slalom-direction">
                        <span className={direction === 'left' ? 'active' : ''}>
                            ← LEFT
                        </span>

                        <span className={direction === 'center' ? 'active' : ''}>
                            CENTER
                        </span>

                        <span className={direction === 'right' ? 'active' : ''}>
                            RIGHT →
                        </span>
                    </div>
                </section>

                {/* RIGHT SIDE DASHBOARD */}
                <aside className="slalom-dashboard">

                    <h3>
                        <Activity />
                        Balance Performance
                    </h3>

                    <div className="slalom-stat-card">
                        <div className="slalom-stat-icon blue">
                            <MoveHorizontal />
                        </div>

                        <div>
                            <span>Lateral Weight Shift</span>
                            <strong>
                                {analytics.lateralAmplitude.toFixed(3)}
                            </strong>
                            <small>Normalized displacement</small>
                        </div>
                    </div>

                    <div className="slalom-stat-card">
                        <div className="slalom-stat-icon green">
                            <Activity />
                        </div>

                        <div>
                            <span>Movement Stability</span>
                            <strong>{analytics.stabilityScore}%</strong>
                            <small>Movement smoothness estimate</small>
                        </div>
                    </div>

                    <div className="slalom-stat-card">
                        <div className="slalom-stat-icon yellow">
                            <FishIcon />
                        </div>

                        <div>
                            <span>Fish Collected</span>
                            <strong>{score / 10}</strong>
                            <small>10 points per fish</small>
                        </div>
                    </div>

                    <div className="slalom-stat-card">
                        <div className="slalom-stat-icon purple">
                            <MoveHorizontal />
                        </div>

                        <div>
                            <span>Slalom Symmetry</span>
                            <strong>{analytics.symmetryScore}%</strong>
                            <small>Left / Right movement balance</small>
                        </div>
                    </div>

                    {/* Direction counts */}
                    <div className="slalom-shift-summary">
                        <h4>Movement Summary</h4>

                        <div>
                            <span>Left shifts</span>
                            <strong>{analytics.leftShiftCount}</strong>
                        </div>

                        <div>
                            <span>Right shifts</span>
                            <strong>{analytics.rightShiftCount}</strong>
                        </div>
                    </div>

                    <div className="slalom-score-card">
                        <Trophy />
                        <div>
                            <span>Total Game Score</span>
                            <strong>{score}</strong>
                        </div>
                    </div>

                </aside>
            </div>
        </div>
    );
}
