import React, { useState } from "react";
import Header from "./Header";
import BottomNav from "./BottomNav";
import Settings from "./Settings";

import "./Layout.css";

const Layout = ({ children, onPremiumClick }) => {
    const [showSettings, setShowSettings] = useState(false);

    return (
        <div className="layout-container">
            <Header onSettingsClick={() => setShowSettings(true)} onPremiumClick={onPremiumClick} />

            {showSettings && (
                <>
                    <div className="settings-backdrop" onClick={() => setShowSettings(false)} />
                    <div className="settings-overlay">
                        <Settings onBack={() => setShowSettings(false)} />
                    </div>
                </>
            )}

            <main className="layout-content">
                {children}
            </main>

            <BottomNav />
        </div>
    );
};

export default Layout;
