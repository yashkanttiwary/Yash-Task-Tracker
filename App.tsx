import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { KanbanBoard } from './components/KanbanBoard';
import { Header } from './components/Header';
import { useTaskManager } from './hooks/useTaskManager';
import { Task, Status, Priority, GamificationData, Settings, Blocker } from './types';
import { EditTaskModal } from './components/EditTaskModal';
import { BlockerModal } from './components/BlockerModal';
import { ResolveBlockerModal } from './components/ResolveBlockerModal';
import { AIAssistantModal } from './components/AIAssistantModal';
import { CalendarView } from './components/CalendarView';
import { manageTasksWithAI, generateTaskSummary } from './services/geminiService';
import { PomodoroTimer } from './components/PomodoroTimer';
import { initGoogleClient, signIn, signOut } from './services/googleAuthService';
import { COLUMN_STATUSES } from './constants';
import { ShortcutsModal } from './components/ShortcutsModal';

// This is a global declaration for the confetti library loaded from CDN
declare const confetti: any;

interface GoogleAuthState {
    gapiLoaded: boolean;
    gisLoaded: boolean;
    isSignedIn: boolean;
    error?: Error;
    disabled?: boolean;
}

const App: React.FC = () => {
    const {
        tasks,
        columns,
        columnLayouts,
        addTask,
        updateTask,
        moveTask,
        setAllTasks,
        getTasksByStatus,
        updateColumnLayout,
        resetColumnLayouts,
        isLoading,
        error
    } = useTaskManager();

    const [editingTask, setEditingTask] = useState<Task | null>(null);
    const [blockingTask, setBlockingTask] = useState<Task | null>(null);
    const [resolvingBlockerTask, setResolvingBlockerTask] = useState<{ task: Task; newStatus: Status; newIndex: number } | null>(null);
    const [isTodayView, setIsTodayView] = useState<boolean>(false);
    const [showBreakReminder, setShowBreakReminder] = useState<boolean>(false);
    const [showAIModal, setShowAIModal] = useState(false);
    const [isAIProcessing, setIsAIProcessing] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
    const [viewMode, setViewMode] = useState<'kanban' | 'calendar'>('kanban');
    
    // New States for Gamification, Timer, Settings, and Context Menu
    const [activeTaskTimer, setActiveTaskTimer] = useState<{taskId: string, startTime: number} | null>(null);
    const [gamification, setGamification] = useState<GamificationData>({
        xp: 0,
        level: 1,
        streak: { current: 0, longest: 0, lastCompletionDate: null }
    });
    const [settings, setSettings] = useState<Settings>({
        dailyBudget: 8, // Default hours for time budget bar
        timezone: 'Asia/Kolkata', // Default timezone
        // Pomodoro settings
        pomodoroFocus: 25,
        pomodoroShortBreak: 5,
        pomodoroLongBreak: 15,
        showPomodoroTimer: false, // Default to hidden
        googleSheetId: '',
    });
    const [showLevelUp, setShowLevelUp] = useState(false);
    const [leveledUpTo, setLeveledUpTo] = useState(0);
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; task: Task } | null>(null);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);


    const [googleAuth, setGoogleAuth] = useState<GoogleAuthState>({
        gapiLoaded: false,
        gisLoaded: false,
        isSignedIn: false,
        disabled: false,
    });
    
    // Initialize Google Clients
    useEffect(() => {
        const initialize = async () => {
            try {
                const { gapiLoaded, gisLoaded, disabled } = await initGoogleClient();
                if (disabled) {
                    setGoogleAuth(prev => ({ ...prev, disabled: true }));
                } else {
                    // FIX: Check for an existing session token on load. If one exists,
                    // the user is already signed in.
                    const token = gapi.client.getToken();
                    setGoogleAuth(prev => ({ 
                        ...prev, 
                        gapiLoaded, 
                        gisLoaded,
                        isSignedIn: token !== null 
                    }));
                }
            } catch (error: any) {
                console.error("Error initializing Google clients:", error);
                setGoogleAuth(prev => ({...prev, error: new Error("Could not connect to Google services. Please check your network or configuration.") }));
            }
        };
        initialize();
    }, []);


    // Load/Save theme, settings, and gamification data from/to localStorage
    useEffect(() => {
        const root = window.document.documentElement;
        if (theme === 'light') {
            root.classList.remove('dark');
        } else {
            root.classList.add('dark');
        }
        localStorage.setItem('theme', theme);
    }, [theme]);

    useEffect(() => {
        const savedSettings = localStorage.getItem('taskMasterSettings');
        if (savedSettings) {
             setSettings(prev => ({...prev, ...JSON.parse(savedSettings)}));
        }
        
        const savedGamification = localStorage.getItem('taskMasterGamification');
        if (savedGamification) setGamification(JSON.parse(savedGamification));
    }, []);

    useEffect(() => {
        localStorage.setItem('taskMasterSettings', JSON.stringify(settings));
    }, [settings]);

    useEffect(() => {
        localStorage.setItem('taskMasterGamification', JSON.stringify(gamification));
    }, [gamification]);
    
    // Global click listener to close the context menu
    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        window.addEventListener("click", handleClick);
        return () => window.removeEventListener("click", handleClick);
    }, []);

    const handleOpenAddTaskModal = useCallback((status: Status, scheduledDateTime?: string) => {
        const baseDate = scheduledDateTime ? new Date(scheduledDateTime) : new Date();
        setEditingTask({
            id: `new-${Date.now()}`,
            title: '',
            status,
            priority: 'Medium',
            dueDate: baseDate.toISOString().split('T')[0],
            createdDate: new Date().toISOString(),
            lastModified: new Date().toISOString(),
            tags: [],
            subtasks: [],
            statusChangeDate: new Date().toISOString(),
            actualTimeSpent: 0,
            scheduledStartDateTime: scheduledDateTime,
            dependencies: [],
            blockers: [],
        });
    }, []);

    // Keyboard shortcuts handler
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement;
            const isEditing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
    
            // Modal-closing Escape key (highest priority)
            if (e.key === 'Escape') {
                if (contextMenu) setContextMenu(null);
                else if (editingTask) setEditingTask(null);
                else if (blockingTask) setBlockingTask(null);
                else if (resolvingBlockerTask) setResolvingBlockerTask(null);
                else if (showAIModal) setShowAIModal(false);
                else if (showShortcutsModal) setShowShortcutsModal(false);
                return;
            }
    
            // Prevent global shortcuts while typing in inputs
            if (isEditing) {
                return;
            }
    
            // Global shortcuts
            switch (e.key.toLowerCase()) {
                case 'n':
                case 'a':
                    e.preventDefault();
                    handleOpenAddTaskModal('To Do');
                    break;
                case 'i':
                case 'm':
                    e.preventDefault();
                    setShowAIModal(true);
                    break;
                case 't':
                    e.preventDefault();
                    setIsTodayView(prev => !prev);
                    break;
                case 'v':
                    e.preventDefault();
                    setViewMode(prev => (prev === 'kanban' ? 'calendar' : 'kanban'));
                    break;
                case '?':
                    e.preventDefault();
                    setShowShortcutsModal(true);
                    break;
                default:
                    break;
            }
        };
    
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [
        editingTask, 
        blockingTask, 
        resolvingBlockerTask, 
        showAIModal, 
        showShortcutsModal, 
        contextMenu, 
        isTodayView, 
        viewMode, 
        handleOpenAddTaskModal
    ]);


    const toggleTheme = () => {
        setTheme(prevTheme => (prevTheme === 'dark' ? 'light' : 'dark'));
    };

    const xpForPriority: Record<Priority, number> = { 'Critical': 50, 'High': 30, 'Medium': 20, 'Low': 10 };

    const handleTaskCompletion = useCallback((task: Task) => {
        setGamification(prev => {
            // XP calculation
            let earnedXp = xpForPriority[task.priority] || 10;
            if (task.timeEstimate) {
                earnedXp += Math.round(task.timeEstimate * 5); // 5 bonus XP per estimated hour
            }

            const newXp = prev.xp + earnedXp;
            let newLevel = prev.level;
            let xpForNextLevel = newLevel * 100;
            
            if (newXp >= xpForNextLevel) {
                newLevel++;
                setLeveledUpTo(newLevel);
                setShowLevelUp(true);
                setTimeout(() => setShowLevelUp(false), 4000);
                 confetti({
                    particleCount: 300,
                    spread: 120,
                    origin: { y: 0.6 },
                    colors: ['#818cf8', '#c084fc', '#4ade80', '#facc15']
                });
            }

            // Streak calculation
            let newStreak = { ...prev.streak };
            const today = new Date().toISOString().split('T')[0];
            if (prev.streak.lastCompletionDate !== today) {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                if (prev.streak.lastCompletionDate === yesterday.toISOString().split('T')[0]) {
                    newStreak.current++;
                } else {
                    newStreak.current = 1;
                }
                newStreak.lastCompletionDate = today;
                if (newStreak.current > newStreak.longest) {
                    newStreak.longest = newStreak.current;
                }
            }
            
            return {
                xp: newXp,
                level: newLevel,
                streak: newStreak
            };
        });
    }, [xpForPriority]);

    const handleToggleTimer = (taskId: string) => {
        // Stop current timer if any
        if (activeTaskTimer) {
            const duration = Date.now() - activeTaskTimer.startTime; // in ms
            const task = tasks.find(t => t.id === activeTaskTimer.taskId);
            if (task) {
                const updatedTask = {
                    ...task,
                    actualTimeSpent: (task.actualTimeSpent || 0) + Math.round(duration / 1000) // convert to seconds
                };
                updateTask(updatedTask);
            }
        }

        // Start new timer if clicking a different task, or toggle off
        if (activeTaskTimer?.taskId === taskId) {
            setActiveTaskTimer(null); // Toggling off
        } else {
            setActiveTaskTimer({ taskId, startTime: Date.now() }); // Starting/switching
        }
    };
    
    const performActualTaskMove = useCallback((task: Task, newStatus: Status, newIndex: number) => {
        // Auto-stop timer if moved from "In Progress"
        if (task.status === 'In Progress' && newStatus !== 'In Progress' && activeTaskTimer?.taskId === task.id) {
            handleToggleTimer(task.id);
        }

        if (newStatus === 'Done' && !task.xpAwarded) {
            confetti({
                particleCount: 200,
                spread: 90,
                origin: { y: 0.6 }
            });
            try {
                const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
                const oscillator = audioContext.createOscillator();
                const gainNode = audioContext.createGain();
                oscillator.connect(gainNode);
                gainNode.connect(audioContext.destination);
                oscillator.type = 'sine';
                oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime); // C5
                gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.00001, audioContext.currentTime + 0.7);
                oscillator.start(audioContext.currentTime);
                oscillator.stop(audioContext.currentTime + 0.7);
            } catch (e) {
                console.error("Could not play sound:", e);
            }
            handleTaskCompletion(task);
        }
        moveTask(task.id, newStatus, newIndex);
    }, [activeTaskTimer, handleTaskCompletion, moveTask, handleToggleTimer]);


    const handleTaskMove = (taskId: string, newStatus: Status, newIndex: number) => {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;

        // Dependency Check
        if (task.isBlockedByDependencies && newStatus === 'In Progress') {
            const blockerTasks = task.dependencies?.map(depId => tasks.find(t => t.id === depId)?.title).filter(Boolean).join(', ');
            alert(`This task is blocked by dependencies. Please complete the following tasks first: ${blockerTasks}`);
            return;
        }

        const activeBlocker = task.blockers?.find(b => !b.resolved);

        // Moving FROM Blocker column
        if (task.status === 'Blocker' && newStatus !== 'Blocker' && activeBlocker) {
            setResolvingBlockerTask({ task, newStatus, newIndex });
            return;
        }
        
        // Moving TO Blocker column
        if (newStatus === 'Blocker' && !activeBlocker) {
            setBlockingTask(task);
            return; // Open modal to add a new blocker reason
        }

        performActualTaskMove(task, newStatus, newIndex);
    };
    
    const handleSetBlocker = (task: Task, reason: string) => {
        const newBlocker: Blocker = {
            id: `blocker-${Date.now()}-${Math.random()}`,
            reason,
            createdDate: new Date().toISOString(),
            resolved: false,
        };
        const updatedTask = {
            ...task,
            blockers: [...(task.blockers || []), newBlocker],
        };
        updateTask(updatedTask); // Save the new blocker
        moveTask(task.id, 'Blocker', 0); // Then move the task
        setBlockingTask(null);
    };

    const handleResolveBlocker = (task: Task) => {
        if (!resolvingBlockerTask) return;
        const { newStatus, newIndex } = resolvingBlockerTask;
        const now = new Date().toISOString();

        const updatedBlockers = task.blockers?.map(b => 
            !b.resolved ? { ...b, resolved: true, resolvedDate: now } : b
        );

        const updatedTask = { ...task, blockers: updatedBlockers };
        
        updateTask(updatedTask); // First save the resolved blocker
        performActualTaskMove(updatedTask, newStatus, newIndex); // Then perform the move

        setResolvingBlockerTask(null);
    };

    const handleEditTask = (task: Task) => {
        setEditingTask(task);
    };

    const handleSaveTask = (taskToSave: Task) => {
        if (taskToSave.id.startsWith('new-')) {
            const { id, createdDate, lastModified, ...newTaskData } = taskToSave;
            addTask(newTaskData as Omit<Task, 'id' | 'createdDate' | 'lastModified'>);
        } else {
            updateTask(taskToSave);
        }
        setEditingTask(null);
    };
    
    const handleAICommand = async (command: string) => {
        setIsAIProcessing(true);
        setAiError(null);
        setAiSummary(null);
        try {
            const updatedTasks = await manageTasksWithAI(command, tasks);
            setAllTasks(updatedTasks);
            setShowAIModal(false);
        } catch (error: any) {
            setAiError(error.message || 'An unknown error occurred.');
        } finally {
            setIsAIProcessing(false);
        }
    };

    const handleGenerateSummary = async () => {
        setIsAIProcessing(true);
        setAiError(null);
        setAiSummary(null);
        try {
            const summary = await generateTaskSummary(tasks);
            setAiSummary(summary);
        } catch (error: any) {
            setAiError(error.message || 'An unknown error occurred while generating summary.');
        } finally {
            setIsAIProcessing(false);
        }
    };
    
    const filteredTasks = isTodayView
        ? tasks.filter(task => {
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const dueDate = new Date(task.dueDate);
              dueDate.setHours(0, 0, 0, 0);
              return dueDate.getTime() === today.getTime();
          })
        : tasks;

    const handleGoogleSignIn = async () => {
        try {
            await signIn();
            setGoogleAuth(prev => ({ ...prev, isSignedIn: true }));
        } catch (error) {
            console.error("Sign in failed", error);
        }
    };
    
    const handleGoogleSignOut = () => {
        signOut();
        setGoogleAuth(prev => ({ ...prev, isSignedIn: false }));
    };
    
    const handleOpenContextMenu = (e: React.MouseEvent, task: Task) => {
        e.preventDefault();
        setContextMenu({ x: e.clientX, y: e.clientY, task });
    };

    const handleChangeStatusFromContextMenu = (task: Task, newStatus: Status) => {
        handleTaskMove(task.id, newStatus, 0);
        setContextMenu(null);
    };


    return (
        <div className="bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-white min-h-screen font-sans bg-gradient-to-br from-gray-100 via-purple-100/20 to-gray-100 dark:from-gray-900 dark:via-purple-900/20 dark:to-gray-900 transition-colors duration-300">
            <Header
                tasks={tasks}
                isTodayView={isTodayView}
                setIsTodayView={setIsTodayView}
                onOpenAIAssistant={() => setShowAIModal(true)}
                onToggleTheme={toggleTheme}
                currentTheme={theme}
                onResetLayout={resetColumnLayouts}
                gamification={gamification}
                settings={settings}
                onUpdateSettings={(newSettings) => setSettings(prev => ({...prev, ...newSettings}))}
                currentViewMode={viewMode}
                onViewModeChange={setViewMode}
                googleAuthState={googleAuth}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleSignOut={handleGoogleSignOut}
                onOpenShortcutsModal={() => setShowShortcutsModal(true)}
            />

            <main className="p-4 sm:p-6 lg:p-8 h-[calc(100vh-200px)] overflow-auto">
                {isLoading && (
                    <div className="flex justify-center items-center h-full">
                        <i className="fas fa-spinner fa-spin text-4xl text-indigo-500 dark:text-indigo-400"></i>
                        <span className="ml-4 text-xl">Loading tasks...</span>
                    </div>
                )}
                {error && <div className="text-center text-red-500 dark:text-red-400 text-lg">{error}</div>}
                {!isLoading && !error && (
                    <>
                    {viewMode === 'kanban' && (
                        <KanbanBoard
                            tasks={tasks}
                            columns={columns}
                            columnLayouts={columnLayouts}
                            getTasksByStatus={(status) => getTasksByStatus(status, filteredTasks)}
                            onTaskMove={handleTaskMove}
                            onEditTask={handleEditTask}
                            onAddTask={(status) => handleOpenAddTaskModal(status)}
                            onUpdateColumnLayout={updateColumnLayout}
                            activeTaskTimer={activeTaskTimer}
                            onToggleTimer={handleToggleTimer}
                            onOpenContextMenu={handleOpenContextMenu}
                        />
                    )}
                    {viewMode === 'calendar' && (
                        <CalendarView
                            tasks={tasks}
                            onUpdateTask={updateTask}
                            onEditTask={handleEditTask}
                            onAddTask={handleOpenAddTaskModal}
                            timezone={settings.timezone}
                        />
                    )}
                    </>
                )}
            </main>

            {editingTask && (
                <EditTaskModal
                    task={editingTask}
                    allTasks={tasks}
                    onSave={handleSaveTask}
                    onClose={() => setEditingTask(null)}
                />
            )}
            {blockingTask && (
                 <BlockerModal
                    task={blockingTask}
                    onSetBlocker={handleSetBlocker}
                    onClose={() => setBlockingTask(null)}
                />
            )}
            {resolvingBlockerTask && (
                <ResolveBlockerModal
                    task={resolvingBlockerTask.task}
                    onResolve={handleResolveBlocker}
                    onClose={() => setResolvingBlockerTask(null)}
                />
            )}
             {showAIModal && (
                <AIAssistantModal
                    onClose={() => {
                        setShowAIModal(false);
                        setAiError(null);
                        setAiSummary(null);
                    }}
                    onProcessCommand={handleAICommand}
                    isLoading={isAIProcessing}
                    error={aiError}
                    onGenerateSummary={handleGenerateSummary}
                    summary={aiSummary}
                />
            )}
            {showShortcutsModal && (
                <ShortcutsModal onClose={() => setShowShortcutsModal(false)} />
            )}
            {showLevelUp && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 pointer-events-none">
                    <div className="bg-gray-800 rounded-lg shadow-2xl p-8 text-center border-2 border-yellow-400">
                        <h2 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 to-amber-500 mb-4 animate-pulse">LEVEL UP!</h2>
                        <p className="text-gray-200 text-2xl">You've reached Level {leveledUpTo}!</p>
                    </div>
                </div>
            )}
             {settings.showPomodoroTimer && <PomodoroTimer settings={settings} />}
             {contextMenu && (
                <div
                    style={{ top: contextMenu.y, left: contextMenu.x }}
                    className="absolute z-50 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg py-1"
                    onClick={(e) => e.stopPropagation()} // Prevent closing when clicking inside
                    onContextMenu={(e) => e.preventDefault()} // Prevent another context menu on top
                >
                    <div className="px-3 py-1 text-sm font-bold border-b border-gray-200 dark:border-gray-700 mb-1 truncate max-w-xs">{contextMenu.task.title}</div>
                    <p className="px-3 pb-2 text-xs text-gray-500 dark:text-gray-400">Move to:</p>
                    {COLUMN_STATUSES.map(status => (
                        <button
                            key={status}
                            onClick={() => handleChangeStatusFromContextMenu(contextMenu.task, status)}
                            className="block w-full text-left px-3 py-1 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                            disabled={contextMenu.task.status === status}
                        >
                            {status}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default App;
