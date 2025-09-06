import React from 'react';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { config } from './wagmi';
import DataChainSystem from './DataChainSystem';
import './App.css';

// 创建查询客户端
const queryClient = new QueryClient();

function App() {
  return (
    <div className="App">
      <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
          <DataChainSystem />
        </QueryClientProvider>
      </WagmiProvider>
    </div>
  );
}

export default App;
