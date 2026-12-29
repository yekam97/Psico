"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

export function ThemeToggle({ className = "", compact = false }: { className?: string; compact?: boolean }) {
    const { theme, setTheme, resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted && compact) return <div className="w-11 h-11" />;
    if (!mounted) {
        return (
            <div className={`flex items-center gap-1 p-1 rounded-full bg-gray-100 dark:bg-gray-800 ${className}`}>
                <div className="w-8 h-8" />
                <div className="w-8 h-8" />
                <div className="w-8 h-8" />
            </div>
        );
    }

    const options = [
        { value: "light", icon: Sun, label: "Claro" },
        { value: "dark", icon: Moon, label: "Oscuro" },
        { value: "system", icon: Monitor, label: "Sistema" },
    ];

    if (compact) {
        const dark = resolvedTheme === "dark", Icon = dark ? Sun : Moon;
        return <button type="button" aria-label={dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"} onClick={() => setTheme(dark ? "light" : "dark")} className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-700"><Icon size={20} /></button>;
    }

    return (
        <div className={`flex items-center gap-1 p-1 rounded-full bg-gray-100 dark:bg-gray-700 ${className}`}>
            {options.map(({ value, icon: Icon, label }) => (
                <button
                    key={value}
                    onClick={() => {
                        setTheme(value);
                    }}
                    className={`p-2 rounded-full transition-all ${
                        theme === value
                            ? "bg-white dark:bg-gray-600 text-primary shadow-sm"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                    }`}
                    title={label}
                    aria-label={label}
                >
                    <Icon className="w-4 h-4" />
                </button>
            ))}
        </div>
    );
}
