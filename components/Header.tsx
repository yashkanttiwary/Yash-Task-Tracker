import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Task, GamificationData, Settings } from '../types';

const timezones = [
    'UTC', 'GMT',
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'Europe/London', 'Europe/Paris', 'Europe/Berlin',
    'Asia/Tokyo', 'Asia/Kolkata', 'Australia/Sydney'
];

interface GoogleAuthState {
    gapiLoaded: boolean;
    gisLoaded: boolean;
    isSignedIn: boolean;
    error?: Error;
    disabled?: boolean;
}

interface SettingsPopoverProps {
    settings: Settings;
    onUpdateSettings: (newSettings: Partial<Settings>) => void;
    onClose: () => void;
    googleAuthState: GoogleAuthState;
    onGoogleSignIn: () => void;
    onGoogleSignOut: () => void;
}

const SettingsPopover: React.FC<SettingsPopoverProps> = ({ settings, onUpdateSettings, onClose, googleAuthState, onGoogleSignIn, onGoogleSignOut }) => {
    const popoverRef = useRef<HTMLDivElement>(null);
    const [sheetIdInput, setSheetIdInput] = useState(settings.googleSheetId || '');

    useEffect(() => {
        setSheetIdInput(settings.googleSheetId || '');
    }, [settings.googleSheetId]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
                onClose();
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [onClose]);
    
    const labelClass = "block text-sm font-medium text-gray-700 dark:text-gray-300";
    const inputClass = "mt-1 w-full p-2 bg-gray-100 dark:bg-gray-700 rounded-md border-gray-300 dark:border-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500";
    
    const handleSaveSheetId = () => {
        onUpdateSettings({ googleSheetId: sheetIdInput });
    };

    return (
        <div ref={popoverRef} className="absolute top-12 right-0 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg p-4 w-80 z-30">
            <h3 className="font-bold text-lg mb-4">Settings</h3>
            <div className="space-y-4">
                <div>
                    <label htmlFor="dailyBudget" className={labelClass}>Daily Time Budget (hours)</label>
                    <input
                        id="dailyBudget"
                        type="number"
                        value={settings.dailyBudget}
                        onChange={(e) => onUpdateSettings({ dailyBudget: parseInt(e.target.value) || 8 })}
                         className={inputClass}
                    />
                </div>
                 <div>
                    <label htmlFor="timezone" className={labelClass}>Timezone</label>
                    <select
                        id="timezone"
                        value={settings.timezone}
                        onChange={(e) => onUpdateSettings({ timezone: e.target.value })}
                        className={inputClass}
                    >
                        {timezones.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                    </select>
                </div>
                {/* Pomodoro Timer Settings */}
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                    <div className="flex justify-between items-center mb-2">
                        <h4 className="font-semibold">Pomodoro Timer</h4>
                        <label htmlFor="showPomodoro" className="flex items-center cursor-pointer">
                            <div className="relative">
                                <input 
                                    type="checkbox" 
                                    id="showPomodoro" 
                                    className="sr-only" 
                                    checked={settings.showPomodoroTimer}
                                    onChange={() => onUpdateSettings({ showPomodoroTimer: !settings.showPomodoroTimer })}
                                />
                                <div className="block bg-gray-300 dark:bg-gray-600 w-10 h-6 rounded-full"></div>
                                <div className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${settings.showPomodoroTimer ? 'translate-x-4 bg-indigo-500' : ''}`}></div>
                            </div>
                        </label>
                    </div>
                    <div className={`grid grid-cols-3 gap-2 transition-opacity duration-300 ${settings.showPomodoroTimer ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                         <div>
                            <label htmlFor="pomodoroFocus" className={labelClass}>Focus (min)</label>
                            <input id="pomodoroFocus" type="number" value={settings.pomodoroFocus} onChange={e => onUpdateSettings({ pomodoroFocus: parseInt(e.target.value) || 25 })} className={inputClass} />
                         </div>
                         <div>
                             <label htmlFor="pomodoroShortBreak" className={labelClass}>Short (min)</label>
                            <input id="pomodoroShortBreak" type="number" value={settings.pomodoroShortBreak} onChange={e => onUpdateSettings({ pomodoroShortBreak: parseInt(e.target.value) || 5 })} className={inputClass} />
                         </div>
                         <div>
                             <label htmlFor="pomodoroLongBreak" className={labelClass}>Long (min)</label>
                            <input id="pomodoroLongBreak" type="number" value={settings.pomodoroLongBreak} onChange={e => onUpdateSettings({ pomodoroLongBreak: parseInt(e.target.value) || 15 })} className={inputClass} />
                         </div>
                    </div>
                </div>
                 {/* Google Sheet Sync Settings */}
                 <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                    <h4 className="font-semibold mb-2">Google Sheet Sync</h4>
                    {googleAuthState.error && <p className="text-xs text-red-500 p-2 bg-red-500/10 rounded-md">{googleAuthState.error.message}</p>}

                    {googleAuthState.disabled && (
                        <p className="text-xs text-yellow-600 dark:text-yellow-500 bg-yellow-500/10 p-2 rounded-md">
                            Feature disabled. Set GOOGLE_API_KEY and GOOGLE_CLIENT_ID environment variables to enable.
                        </p>
                    )}

                    {(!googleAuthState.gapiLoaded || !googleAuthState.gisLoaded) && !googleAuthState.error && !googleAuthState.disabled && (
                         <div className="flex items-center text-xs text-gray-500">
                            <i className="fas fa-spinner fa-spin mr-2"></i>
                            <span>Loading Google services...</span>
                        </div>
                    )}
                    
                    {googleAuthState.gapiLoaded && googleAuthState.gisLoaded && !googleAuthState.error && !googleAuthState.disabled && (
                         <>
                            {!googleAuthState.isSignedIn ? (
                                <button onClick={onGoogleSignIn} className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 transition-colors flex items-center justify-center">
                                    <i className="fab fa-google mr-2"></i> Sign in with Google
                                </button>
                            ) : (
                                <div className="space-y-3">
                                    <p className="text-sm text-green-600 dark:text-green-400 font-semibold">✓ Connected to Google</p>
                                    <div>
                                        <label htmlFor="sheetId" className={labelClass}>Google Sheet ID</label>
                                        <div className="flex gap-2">
                                            <input
                                                id="sheetId"
                                                type="text"
                                                placeholder="Enter your Sheet ID or URL"
                                                value={sheetIdInput}
                                                onChange={(e) => setSheetIdInput(e.target.value)}
                                                className={inputClass}
                                            />
                                            <button onClick={handleSaveSheetId} className="px-3 bg-indigo-600 text-white rounded-md text-sm hover:bg-indigo-700">Save</button>
                                        </div>
                                    </div>
                                    <button onClick={onGoogleSignOut} className="w-full bg-red-600 text-white py-2 rounded-md hover:bg-red-700 transition-colors text-sm">
                                        Disconnect
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                 </div>
            </div>
        </div>
    );
};


interface HeaderProps {
    tasks: Task[];
    isTodayView: boolean;
    setIsTodayView: (isToday: boolean) => void;
    onOpenAIAssistant: () => void;
    onToggleTheme: () => void;
    currentTheme: string;
    onResetLayout: () => void;
    gamification: GamificationData;
    settings: Settings;
    onUpdateSettings: (newSettings: Partial<Settings>) => void;
    currentViewMode: 'kanban' | 'calendar';
    onViewModeChange: (mode: 'kanban' | 'calendar') => void;
    googleAuthState: GoogleAuthState;
    onGoogleSignIn: () => void;
    onGoogleSignOut: () => void;
    onOpenShortcutsModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({ tasks, isTodayView, setIsTodayView, onOpenAIAssistant, onToggleTheme, currentTheme, onResetLayout, gamification, settings, onUpdateSettings, currentViewMode, onViewModeChange, googleAuthState, onGoogleSignIn, onGoogleSignOut, onOpenShortcutsModal }) => {
    const totalTasks = tasks.length;
    const progress = totalTasks > 0 ? (tasks.filter(t => t.status === 'Done').length / totalTasks) * 100 : 0;
    
    const [showSettings, setShowSettings] = useState(false);

    const { xp, level, streak } = gamification;
    const xpForCurrentLevel = (level - 1) * 100;
    const xpForNextLevel = level * 100;
    const xpProgress = xpForNextLevel > xpForCurrentLevel ? ((xp - xpForCurrentLevel) / (xpForNextLevel - xpForCurrentLevel)) * 100 : 0;

    const todaysBudgetedTime = useMemo(() => {
        try {
            // Use Intl.DateTimeFormat with 'en-CA' locale to get a consistent 'YYYY-MM-DD' format.
            const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: settings.timezone });
            const todayStr = formatter.format(new Date());

            return tasks
                .filter(task => {
                    // A task must have a scheduled date to be included in the budget.
                    if (!task.scheduledStartDateTime) {
                        return false;
                    }
                    // Compare the task's scheduled date (in the user's timezone) with today's date.
                    const taskDateStr = formatter.format(new Date(task.scheduledStartDateTime));
                    return taskDateStr === todayStr;
                })
                .reduce((sum, task) => sum + (task.timeEstimate || 0), 0);
        } catch (e) {
            console.error("Failed to calculate budget, timezone may be invalid:", settings.timezone);
            return 0; // Return 0 if there's an error (e.g., invalid timezone)
        }
    }, [tasks, settings.timezone]);

    const budgetProgress = settings.dailyBudget > 0 ? (todaysBudgetedTime / settings.dailyBudget) * 100 : 0;


    return (
        <header className="p-4 sm:p-3 bg-white/50 dark:bg-gray-900/50 backdrop-blur-sm border-b border-gray-300 dark:border-gray-700/50 sticky top-0 z-20">
            <div className="max-w-screen-2xl mx-auto flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-y-2">
                     <div className="flex items-center">
                        <i className="fas fa-rocket text-2xl text-indigo-500 dark:text-indigo-400 mr-2"></i>
                        <h1 className="text-xl font-bold tracking-wider">Task Manager</h1>
                     </div>
                     <div className="flex items-center space-x-2 sm:space-x-3">
                         <div className="bg-gray-200 dark:bg-gray-700 p-0.5 rounded-lg flex items-center">
                            <button onClick={() => onViewModeChange('kanban')} className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${currentViewMode === 'kanban' ? 'bg-white dark:bg-gray-800 shadow' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-300/50 dark:hover:bg-gray-600/50'}`}>
                                <i className="fas fa-columns sm:mr-2"></i><span className="hidden sm:inline">Board</span>
                            </button>
                             <button onClick={() => onViewModeChange('calendar')} className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${currentViewMode === 'calendar' ? 'bg-white dark:bg-gray-800 shadow' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-300/50 dark:hover:bg-gray-600/50'}`}>
                                <i className="fas fa-calendar-day sm:mr-2"></i><span className="hidden sm:inline">Calendar</span>
                            </button>
                         </div>
                         <button
                            onClick={onResetLayout}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        >
                            <i className="fas fa-th-large sm:mr-2"></i>
                            <span className="hidden sm:inline">Reset Layout</span>
                        </button>
                         <button
                            onClick={() => setIsTodayView(!isTodayView)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                                isTodayView ? 'bg-green-500 text-white shadow-lg' : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
                            }`}
                        >
                            <i className={`far fa-calendar-check sm:mr-2 ${isTodayView ? 'fa-beat' : ''}`}></i>
                            <span className="hidden sm:inline">Today</span>
                        </button>
                        <button
                            onClick={onOpenAIAssistant}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg flex items-center"
                        >
                            <i className="fas fa-magic-sparkles sm:mr-2"></i>
                            <span className="hidden sm:inline">AI Assistant</span>
                        </button>
                        <div className="relative">
                            <button onClick={() => setShowSettings(s => !s)} className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors" aria-label="Open settings">
                                <i className="fas fa-cog"></i>
                            </button>
                            {showSettings && <SettingsPopover 
                                                settings={settings} 
                                                onUpdateSettings={onUpdateSettings} 
                                                onClose={() => setShowSettings(false)}
                                                googleAuthState={googleAuthState}
                                                onGoogleSignIn={onGoogleSignIn}
                                                onGoogleSignOut={onGoogleSignOut}
                                             />}
                        </div>
                        <button onClick={onToggleTheme} className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors" aria-label="Toggle theme">
                            <i className={`fas ${currentTheme === 'dark' ? 'fa-sun text-yellow-400' : 'fa-moon text-indigo-500'}`}></i>
                        </button>
                        <button onClick={onOpenShortcutsModal} className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors" aria-label="View keyboard shortcuts">
                            <i className="fas fa-keyboard"></i>
                        </button>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-end items-center w-full gap-3">
                    <div className="flex-grow flex items-center gap-2 sm:gap-4 w-full sm:w-auto justify-end">
                        <div className="flex items-center gap-2" title={`Level ${level}`}>
                            <span className="font-bold text-indigo-500 dark:text-indigo-400">Lvl {level}</span>
                            <div className="w-24 sm:w-32 bg-gray-200 dark:bg-gray-700 rounded-full h-2.5" title={`${xp}/${xpForNextLevel} XP`}>
                                <div className="bg-gradient-to-r from-indigo-400 to-purple-500 h-2.5 rounded-full" style={{ width: `${xpProgress}%` }}></div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1 text-orange-500 dark:text-orange-400 font-bold" title={`Current Streak: ${streak.current} days, Longest: ${streak.longest} days`}>
                            <i className="fas fa-fire"></i>
                            <span>{streak.current}</span>
                        </div>
                    </div>
                </div>
                 <div className="flex flex-col sm:flex-row gap-4">
                    <div className="w-full">
                        <div className="flex justify-between text-xs mb-1">
                            <span>Overall Progress</span>
                            <span className="font-semibold">{Math.round(progress)}%</span>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                            <div className="bg-gradient-to-r from-green-400 to-blue-500 h-2 rounded-full" style={{ width: `${progress}%` }}></div>
                        </div>
                    </div>
                     <div className="w-full">
                        <div className="flex justify-between text-xs mb-1">
                            <span>Today's Time Budget</span>
                            <span className="font-semibold">{todaysBudgetedTime.toFixed(1)}h / {settings.dailyBudget}h</span>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                            <div className={`h-2 rounded-full ${budgetProgress > 100 ? 'bg-red-500' : 'bg-yellow-500'}`} style={{ width: `${Math.min(budgetProgress, 100)}%` }}></div>
                        </div>
                    </div>
                </div>

            </div>
        </header>
    );
};
