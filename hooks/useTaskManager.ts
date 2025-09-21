import { useState, useEffect, useCallback } from 'react';
import { Task, Status, ColumnLayout } from '../types';
import { COLUMN_STATUSES } from '../constants';
import { generateInitialTasks } from '../services/geminiService';

const COLUMN_WIDTH = 320; // Corresponds to w-80
const COLUMN_GAP = 24; // Corresponds to gap-6

// Function to process tasks and update their dependency status
const processTasksWithDependencies = (tasksToProcess: Task[]): Task[] => {
    const taskMap = new Map(tasksToProcess.map(t => [t.id, t]));
    return tasksToProcess.map(task => {
        let isBlocked = false;
        if (task.dependencies && task.dependencies.length > 0) {
            for (const depId of task.dependencies) {
                const dependencyTask = taskMap.get(depId);
                // A task is blocked if any of its dependencies exist and are not 'Done'
                if (dependencyTask && dependencyTask.status !== 'Done') {
                    isBlocked = true;
                    break;
                }
            }
        }
        return { ...task, isBlockedByDependencies: isBlocked };
    });
};


export const useTaskManager = () => {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [columnLayouts, setColumnLayouts] = useState<ColumnLayout[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const getDefaultLayout = useCallback((): ColumnLayout[] => {
        return COLUMN_STATUSES.map((status, index) => ({
            id: status,
            x: index * (COLUMN_WIDTH + COLUMN_GAP),
            y: 0,
            zIndex: 10
        }));
    }, []);

    useEffect(() => {
        const loadData = async () => {
            setIsLoading(true);
            setError(null);
            try {
                // Load Tasks
                const savedTasks = localStorage.getItem('tasks');
                let loadedTasks: Task[] = [];
                if (savedTasks && savedTasks !== '[]') {
                    const parsedTasks = JSON.parse(savedTasks).map((task: any) => {
                        // Backfill blocker data for backward compatibility
                        let blockers = task.blockers || [];
                        if (task.blockerReason && !blockers.some((b: any) => b.reason === task.blockerReason)) {
                            blockers.push({
                                id: `blocker-${Date.now()}-${Math.random()}`,
                                reason: task.blockerReason,
                                createdDate: task.statusChangeDate || new Date().toISOString(),
                                resolved: false,
                            });
                        }
                        delete task.blockerReason; // Remove old field

                        return {
                            ...task,
                            dueDate: task.dueDate || new Date().toISOString().split('T')[0],
                            statusChangeDate: task.statusChangeDate || task.lastModified || new Date().toISOString(),
                            actualTimeSpent: task.actualTimeSpent || 0,
                            xpAwarded: task.xpAwarded || (task.status === 'Done'),
                            scheduledStartDateTime: task.scheduledStartDateTime,
                            dependencies: task.dependencies || [],
                            blockers: blockers,
                        };
                    });
                    loadedTasks = parsedTasks;
                } else {
                    const initialTasks = await generateInitialTasks();
                     const initialTasksWithNewFields = initialTasks.map(t => ({
                        ...t,
                        statusChangeDate: t.statusChangeDate || t.createdDate,
                        actualTimeSpent: t.actualTimeSpent || 0,
                        xpAwarded: t.xpAwarded || (t.status === 'Done'),
                        scheduledStartDateTime: t.scheduledStartDateTime,
                        dependencies: t.dependencies || [],
                        blockers: t.blockers || [],
                    }));
                    loadedTasks = initialTasksWithNewFields;
                }
                setTasks(processTasksWithDependencies(loadedTasks));

                // Load Column Layouts
                const savedLayouts = localStorage.getItem('columnLayouts');
                if (savedLayouts) {
                    setColumnLayouts(JSON.parse(savedLayouts));
                } else {
                    setColumnLayouts(getDefaultLayout());
                }

            } catch (err) {
                console.error(err);
                setError('Could not fetch initial tasks from AI. Using sample data.');
                // Fallback data
                const today = new Date();
                const tomorrow = new Date(today);
                tomorrow.setDate(tomorrow.getDate() + 1);

                // FIX: Explicitly type `fallbackTasks` as `Task[]` to prevent TypeScript
                // from widening the `status` and `priority` properties to `string`.
                const fallbackTasks: Task[] = [
                    { id: '1', title: 'Setup project', status: 'Done', priority: 'High', createdDate: new Date().toISOString(), lastModified: new Date().toISOString(), dueDate: today.toISOString().split('T')[0], statusChangeDate: new Date().toISOString(), actualTimeSpent: 3600, completionDate: new Date().toISOString(), xpAwarded: true, dependencies: [] },
                    // FIX: Corrected a typo from `new `Date`()` to `new Date()`. The backticks caused a syntax error.
                    { id: '2', title: 'Develop UI', status: 'In Progress', priority: 'Critical', createdDate: new Date().toISOString(), lastModified: new Date().toISOString(), dueDate: tomorrow.toISOString().split('T')[0], statusChangeDate: new Date().toISOString(), actualTimeSpent: 1800, xpAwarded: false, dependencies: ['1'] },
                ];
                setTasks(processTasksWithDependencies(fallbackTasks));
                setColumnLayouts(getDefaultLayout());
            } finally {
                setIsLoading(false);
            }
        };
        loadData();
    }, [getDefaultLayout]);

    useEffect(() => {
        if (!isLoading) {
            localStorage.setItem('tasks', JSON.stringify(tasks));
            localStorage.setItem('columnLayouts', JSON.stringify(columnLayouts));
        }
    }, [tasks, columnLayouts, isLoading]);

    const addTask = useCallback((taskData: Omit<Task, 'id' | 'createdDate' | 'lastModified'>) => {
        const now = new Date().toISOString();
        const newTask: Task = {
            id: `task-${Date.now()}-${Math.random()}`,
            createdDate: now,
            lastModified: now,
            priority: 'Medium',
            tags: [],
            subtasks: [],
            statusChangeDate: now,
            actualTimeSpent: 0,
            xpAwarded: false,
            dependencies: [],
            blockers: [],
            ...taskData,
        };
        setTasks(prevTasks => processTasksWithDependencies([...prevTasks, newTask]));
    }, []);

    const updateTask = useCallback((updatedTask: Task) => {
        setTasks(prevTasks => {
            const newTasks = prevTasks.map(task =>
                task.id === updatedTask.id ? { ...updatedTask, lastModified: new Date().toISOString() } : task
            );
            return processTasksWithDependencies(newTasks);
        });
    }, []);

    const moveTask = useCallback((taskId: string, newStatus: Status, newIndex: number) => {
        setTasks(prevTasks => {
            let taskToMove = { ...prevTasks.find(t => t.id === taskId)! };
            if (!taskToMove) return prevTasks;

            const oldStatus = taskToMove.status;
            const now = new Date().toISOString();
            
            taskToMove.status = newStatus;
            taskToMove.lastModified = now;

            if (oldStatus !== newStatus) {
                taskToMove.statusChangeDate = now;
            }
    
            if (newStatus === 'Done' && !taskToMove.xpAwarded) {
                taskToMove.completionDate = now;
                taskToMove.xpAwarded = true;
            }

            const tasksWithoutMoved = prevTasks.filter(t => t.id !== taskId);
            
            const tasksInNewColumn = tasksWithoutMoved.filter(t => t.status === newStatus);
            tasksInNewColumn.splice(newIndex, 0, taskToMove);

            const otherTasks = tasksWithoutMoved.filter(t => t.status !== newStatus);
            
            const reorderedTasks = [...otherTasks, ...tasksInNewColumn];
            return processTasksWithDependencies(reorderedTasks);
        });
    }, []);
    
    const getTasksByStatus = (status: Status, taskList: Task[] = tasks) => {
        return taskList.filter(task => task.status === status);
    };
    
    const setAllTasks = useCallback((newTasks: Task[]) => {
        const tasksWithDefaults = newTasks.map(task => ({
            ...task,
            statusChangeDate: task.statusChangeDate || task.lastModified,
            actualTimeSpent: task.actualTimeSpent || 0,
            xpAwarded: task.xpAwarded || (task.status === 'Done'),
            scheduledStartDateTime: task.scheduledStartDateTime,
            dependencies: task.dependencies || [],
            blockers: task.blockers || [],
        }));
        setTasks(processTasksWithDependencies(tasksWithDefaults));
    }, []);

    const updateColumnLayout = useCallback((id: Status, newLayout: Omit<ColumnLayout, 'id'>) => {
        setColumnLayouts(prev => {
            const columnToUpdate = prev.find(c => c.id === id);
            if (!columnToUpdate) return prev;
            const otherColumns = prev.filter(c => c.id !== id);
            return [...otherColumns, { ...newLayout, id }];
        });
    }, []);

    const resetColumnLayouts = useCallback(() => {
        setColumnLayouts(getDefaultLayout());
    }, [getDefaultLayout]);

    return {
        tasks,
        columns: COLUMN_STATUSES,
        columnLayouts,
        addTask,
        updateTask,
        moveTask,
        getTasksByStatus,
        setAllTasks,
        updateColumnLayout,
        resetColumnLayouts,
        isLoading,
        error
    };
};