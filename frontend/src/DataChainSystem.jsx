import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAccount, useConnect, useDisconnect, useEnsName, useEnsAvatar, useWalletClient } from 'wagmi';
import { ethers } from 'ethers';
import './DataChainSystem.css';

// 合约配置常量
const CONTRACT_ADDRESS = '0xd85767F86B8bfB9B711Fec5e893692cE6aA9850f'; // Sepolia测试网合约地址
const CONTRACT_ABI = [
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": false,
        "internalType": "string",
        "name": "name",
        "type": "string"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "age",
        "type": "uint256"
      }
    ],
    "name": "Instructor",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "getInfo",
    "outputs": [
      {
        "internalType": "string",
        "name": "",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "sayHi",
    "outputs": [
      {
        "internalType": "string",
        "name": "",
        "type": "string"
      }
    ],
    "stateMutability": "pure",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "_name",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "_age",
        "type": "uint256"
      }
    ],
    "name": "setInfo",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

const DataChainSystem = () => {
  // Wagmi hooks
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { data: walletClient } = useWalletClient();
  
  // ENS hooks
  const { data: ensName } = useEnsName({
    address: address,
    chainId: 1, // 主网上查询ENS
  });
  const { data: ensAvatar } = useEnsAvatar({
    name: ensName,
    chainId: 1, // 主网上查询ENS头像
  });

  // 应用状态
  const [contract, setContract] = useState(null);
  const [activeTab, setActiveTab] = useState('transfer');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [records, setRecords] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [blockSearch, setBlockSearch] = useState({
    fromBlock: '9000000',
    toBlock: ''
  });
  
  // 自定义提示框状态
  const [notification, setNotification] = useState({
    show: false,
    type: 'info', // 'success', 'error', 'warning', 'info'
    title: '',
    message: ''
  });
  
  // 使用useRef来存储已处理的交易hash，避免状态更新导致的重复渲染
  const processedHashesRef = useRef(new Set());

  // 表单状态
  const [transferForm, setTransferForm] = useState({
    amount: '',
    recipient: '',
    message: ''
  });

  const [logForm, setLogForm] = useState({
    name: '',
    age: '',
    message: ''
  });



  // 显示自定义提示框
  const showNotification = (type, title, message) => {
    setNotification({
      show: true,
      type,
      title,
      message
    });
    // 3秒后自动关闭
    setTimeout(() => {
      setNotification(prev => ({ ...prev, show: false }));
    }, 3000);
  };

  // 关闭提示框
  const closeNotification = () => {
    setNotification(prev => ({ ...prev, show: false }));
  };

  // 生成默认头像
  const generateDefaultAvatar = (address) => {
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
      '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
    ];
    const index = parseInt(address.slice(2, 4), 16) % colors.length;
    return {
      backgroundColor: colors[index],
      text: address.slice(2, 4).toUpperCase()
    };
  };

  // 连接钱包 - 使用wagmi
  const handleConnectWallet = () => {
    const metaMaskConnector = connectors.find(connector => connector.name === 'MetaMask');
    if (metaMaskConnector) {
      connect({ connector: metaMaskConnector });
    }
  };

  // 初始化合约
  const initializeContract = useCallback(async () => {
    if (!walletClient || !address) return;

    try {
      // 清理之前的合约实例
      if (contract) {
        contract.removeAllListeners('Instructor');
        console.log('🧹 清理旧的事件监听器');
      }

      // 使用walletClient创建ethers provider
      const provider = new ethers.BrowserProvider(walletClient);
      const signer = await provider.getSigner();
      
      const contractInstance = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      
      // 事件处理函数 - 使用useRef避免闭包问题
      const handleInstructorEvent = (name, age, event) => {
        const txHash = event.log.transactionHash;
        
        console.log('📨 收到Instructor事件:', txHash);
        
        // 使用ref检查是否已处理
        if (processedHashesRef.current.has(txHash)) {
          console.log('⚠️ 重复事件，跳过:', txHash);
          return;
        }
        
        // 标记为已处理
        processedHashesRef.current.add(txHash);
        
        // 创建新记录
        const newRecord = {
          id: `${txHash}-${Date.now()}`, // 使用hash+时间戳作为唯一ID
          type: 'log',
          hash: txHash,
          timestamp: new Date().toLocaleString(),
          data: { name, age: age.toString() },
          status: 'success'
        };
        
        console.log('✅ 添加新记录:', newRecord);
        setRecords(prevRecords => [newRecord, ...prevRecords]);
      };

      // 添加事件监听器
      contractInstance.on('Instructor', handleInstructorEvent);
      setContract(contractInstance);

      // 调试信息
      const listenerCount = contractInstance.listenerCount('Instructor');
      console.log('✅ 合约初始化成功，当前Instructor监听器数量:', listenerCount);
    } catch (error) {
      console.error('❌ 初始化合约失败:', error);
    }
  }, [walletClient, address, contract]);

  // 监听连接状态变化和合约初始化
  useEffect(() => {
    if (isConnected && address && walletClient) {
      console.log('✅ 钱包已连接:', address);
      if (ensName) console.log('📝 ENS名称:', ensName);
      if (ensAvatar) console.log('🖼️ ENS头像:', ensAvatar);
      
      // 只在没有合约实例时初始化
      if (!contract) {
        // 清理之前的hash记录，开始新的会话
        processedHashesRef.current.clear();
        console.log('🔄 开始新的合约会话，清理已处理hash');
        initializeContract();
      }
    } else {
      console.log('⚠️ 钱包未连接');
      // 清理合约监听器
      if (contract) {
        contract.removeAllListeners('Instructor');
        console.log('🧹 清理合约监听器 (钱包断开)');
      }
      setContract(null);
      // 清理已处理的hash记录
      processedHashesRef.current.clear();
    }
  }, [isConnected, address, walletClient, contract, initializeContract, ensName, ensAvatar]);

  // 组件卸载时清理事件监听器
  useEffect(() => {
    return () => {
      if (contract) {
        contract.removeAllListeners('Instructor');
      }
    };
  }, [contract]);

  // 处理转账
  const handleTransfer = async () => {
    if (!walletClient || !transferForm.amount || !transferForm.recipient) {
      showNotification('warning', '信息不完整', '请填写完整的转账信息');
      return;
    }

    setLoading(true);
    setProgress(0);

    try {
      const provider = new ethers.BrowserProvider(walletClient);
      const signer = await provider.getSigner();
      
      // 模拟进度条
      const progressInterval = setInterval(() => {
        setProgress(prev => prev < 80 ? prev + 10 : prev);
      }, 200);

      // 检查目标地址是否为合约地址
      const code = await provider.getCode(transferForm.recipient);
      const isContract = code !== '0x';
      
      const txParams = {
        to: transferForm.recipient,
        value: ethers.parseEther(transferForm.amount),
      };
      
      // 只有当目标是合约地址且有留言时才添加data字段
      if (isContract && transferForm.message) {
        txParams.data = ethers.toUtf8Bytes(transferForm.message);
      }
      
      const tx = await signer.sendTransaction(txParams);

      setProgress(90);
      const receipt = await tx.wait();
      setProgress(100);

      clearInterval(progressInterval);

      const newRecord = {
        id: Date.now(),
        type: 'transfer',
        hash: receipt.hash,
        timestamp: new Date().toLocaleString(),
        data: {
          amount: transferForm.amount,
          recipient: transferForm.recipient,
          message: transferForm.message,
          messageIncluded: isContract && transferForm.message ? true : false
        },
        status: 'success'
      };

      setRecords(prev => [newRecord, ...prev]);
      setTransferForm({ amount: '', recipient: '', message: '' });
      showNotification('success', '转账成功', '交易已成功提交到区块链！');

    } catch (error) {
      console.error('转账失败:', error);
      showNotification('error', '转账失败', error.message);
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  // 处理日志上链
  const handleLogSubmit = async () => {
    if (!contract || !logForm.name || !logForm.age) {
      showNotification('warning', '信息不完整', '请填写完整的日志信息');
      return;
    }

    setLoading(true);
    setProgress(0);

    try {
      const progressInterval = setInterval(() => {
        setProgress(prev => prev < 80 ? prev + 10 : prev);
      }, 200);

      const tx = await contract.setInfo(logForm.name, parseInt(logForm.age));
      setProgress(90);
      await tx.wait();
      setProgress(100);

      clearInterval(progressInterval);
      setLogForm({ name: '', age: '', message: '' });
      showNotification('success', '日志上链成功', '数据已成功记录到区块链！');

    } catch (error) {
      console.error('日志上链失败:', error);
      showNotification('error', '日志上链失败', error.message);
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  // 处理提交
  const handleSubmit = () => {
    if (activeTab === 'transfer') {
      handleTransfer();
    } else {
      handleLogSubmit();
    }
  };

  // 过滤记录
  const filteredRecords = records.filter(record => 
    record.hash.toLowerCase().includes(searchTerm.toLowerCase()) ||
    record.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    JSON.stringify(record.data).toLowerCase().includes(searchTerm.toLowerCase())
  );

  // 格式化地址显示
  const formatAddress = (address) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  // 使用 contract.filters 和 contract.queryFilter 搜索事件
  const handleBlockSearch = async () => {
    if (!contract) {
      showNotification('error', '合约未初始化', '请先连接钱包并等待合约初始化');
      return;
    }

    if (!blockSearch.fromBlock || !blockSearch.toBlock) {
      showNotification('warning', '信息不完整', '请填写起始和结束区块号');
      return;
    }

    setLoading(true);
    try {
      // 创建事件过滤器 - 获取所有 Instructor 事件
      const filter = contract.filters.Instructor();

      console.log('🔍 搜索过滤器:', filter);
      console.log('🔍 区块范围:', blockSearch.fromBlock, '-', blockSearch.toBlock);

      // 使用 queryFilter 查询事件
      const events = await contract.queryFilter(
        filter,
        parseInt(blockSearch.fromBlock),
        parseInt(blockSearch.toBlock)
      );

      console.log('📋 找到的事件:', events);

      // 转换事件为记录格式
      const searchRecords = events.map((event, index) => {
        console.log(`处理事件 ${index + 1}:`, event);
        console.log('事件参数 args:', event.args);
        console.log('事件参数类型:', typeof event.args);
        console.log('args 的键:', event.args ? Object.keys(event.args) : 'args 为空');

        // 安全地获取事件参数
        let name, age;
        try {
          // 尝试不同的方式获取参数
          if (event.args && event.args.length >= 2) {
            // 通过索引获取
            name = event.args[0];
            age = event.args[1];
            console.log('通过索引获取参数:', { name, age });
          } else if (event.args && event.args.name !== undefined) {
            // 通过名称获取
            name = event.args.name;
            age = event.args.age;
            console.log('通过名称获取参数:', { name, age });
          } else {
            console.warn('无法获取事件参数，使用默认值');
            name = '未知';
            age = '0';
          }
        } catch (paramError) {
          console.error('解析事件参数时出错:', paramError);
          name = '解析失败';
          age = '0';
        }

        return {
          id: `search-${event.transactionHash}-${event.logIndex}`,
          type: 'log',
          hash: event.transactionHash,
          timestamp: new Date().toLocaleString(),
          data: {
            name: name.toString(),
            age: age.toString()
          },
          status: 'success',
          blockNumber: event.blockNumber,
          logIndex: event.logIndex
        };
      });

      // 将搜索结果添加到记录列表顶部
      setRecords(prev => [...searchRecords, ...prev]);
      
      showNotification('success', '搜索完成', `找到 ${events.length} 条匹配的事件记录`);

    } catch (error) {
      console.error('❌ 区块搜索失败:', error);
      showNotification('error', '区块搜索失败', error.message);
    } finally {
      setLoading(false);
    }
  };

  // 清空搜索结果
  const handleClearSearch = () => {
    setBlockSearch({
      fromBlock: '9000000',
      toBlock: ''
    });
    // 移除搜索结果（保留其他记录）
    setRecords(prev => prev.filter(record => !record.id.startsWith('search-')));
  };

  // 渲染钱包头像
  const renderAvatar = () => {
    if (ensAvatar) {
      return (
        <img 
          src={ensAvatar} 
          alt="ENS Avatar" 
          className="avatar-image"
          onError={(e) => {
            // 如果图片加载失败，显示默认头像
            e.target.style.display = 'none';
            e.target.nextSibling.style.display = 'flex';
          }}
        />
      );
    } else if (address) {
      const defaultAvatar = generateDefaultAvatar(address);
      return (
        <div 
          className="avatar-default"
          style={{ backgroundColor: defaultAvatar.backgroundColor }}
        >
          {defaultAvatar.text}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="data-chain-system">
      {/* 头部 */}
      <header className="header">
        <div className="header-left">
          <h1>🔗 数据上链系统</h1>
        </div>
        <div className="header-right">
          {isConnected && address ? (
            <div className="wallet-info">
              <div className="avatar">
                {renderAvatar()}
                {ensAvatar && (
                  <div 
                    className="avatar-default" 
                    style={{ 
                      backgroundColor: generateDefaultAvatar(address).backgroundColor,
                      display: 'none' 
                    }}
                  >
                    {generateDefaultAvatar(address).text}
                  </div>
                )}
              </div>
              <div className="wallet-details">
                <span className="ens-name">
                  {ensName || formatAddress(address)}
                </span>
                {ensName && (
                  <span className="wallet-address">
                    {formatAddress(address)}
                  </span>
                )}
              </div>
              <button 
                className="disconnect-btn"
                onClick={() => disconnect()}
                style={{
                  marginLeft: '10px',
                  padding: '5px 10px',
                  fontSize: '12px',
                  background: 'rgba(255,255,255,0.2)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  borderRadius: '15px',
                  color: 'white',
                  cursor: 'pointer'
                }}
              >
                🔌 断开
              </button>
            </div>
          ) : (
            <button 
              className="connect-btn" 
              onClick={handleConnectWallet}
              disabled={isConnecting}
            >
              {isConnecting ? '连接中...' : '连接钱包'}
            </button>
          )}
        </div>
      </header>

      {/* 主要内容 */}
      <main className="main-content">
        {/* Tab栏 */}
        <div className="tab-container">
          <div className="tab-buttons">
            <button 
              className={`tab-btn ${activeTab === 'transfer' ? 'active' : ''}`}
              onClick={() => setActiveTab('transfer')}
            >
              💸 转账方式
            </button>
            <button 
              className={`tab-btn ${activeTab === 'log' ? 'active' : ''}`}
              onClick={() => setActiveTab('log')}
            >
              📝 日志方式
            </button>
          </div>

          {/* Tab内容 */}
          <div className="tab-content">
            {activeTab === 'transfer' ? (
              <div className="transfer-form">
                <div className="form-group">
                  <label>转账金额 (ETH)</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="请输入转账金额"
                    value={transferForm.amount}
                    onChange={(e) => setTransferForm({...transferForm, amount: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>收款账户</label>
                  <input
                    type="text"
                    placeholder="请输入收款地址 (0x...)"
                    value={transferForm.recipient}
                    onChange={(e) => setTransferForm({...transferForm, recipient: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>数据留言</label>
                  <textarea
                    placeholder="请输入留言信息（仅对合约地址有效，普通地址会忽略留言）"
                    value={transferForm.message}
                    onChange={(e) => setTransferForm({...transferForm, message: e.target.value})}
                    rows={3}
                  />
                  <small style={{ color: '#6c757d', fontSize: '12px', marginTop: '5px' }}>
                    💡 提示：只有向合约地址转账时才会包含留言数据
                  </small>
                </div>
              </div>
            ) : (
              <div className="log-form">
                <div className="form-group">
                  <label>姓名</label>
                  <input
                    type="text"
                    placeholder="请输入姓名"
                    value={logForm.name}
                    onChange={(e) => setLogForm({...logForm, name: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>年龄</label>
                  <input
                    type="number"
                    placeholder="请输入年龄"
                    value={logForm.age}
                    onChange={(e) => setLogForm({...logForm, age: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>备注信息</label>
                  <textarea
                    placeholder="请输入备注信息（可选）"
                    value={logForm.message}
                    onChange={(e) => setLogForm({...logForm, message: e.target.value})}
                    rows={3}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 进度条和提交按钮 */}
        <div className="submit-section">
          {loading && (
            <div className="progress-container">
              <div className="progress-bar">
                <div 
                  className="progress-fill" 
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="progress-text">{progress}%</span>
            </div>
          )}
          <button 
            className="submit-btn"
            onClick={handleSubmit}
            disabled={!isConnected || !address || loading}
          >
            {loading ? '处理中...' : '提交上链'}
          </button>
        </div>

        {/* 数据记录 */}
        <div className="records-section">
          <div className="records-header">
            <h3>📊 数据上链记录</h3>
            <div className="search-box">
              <input
                type="text"
                placeholder="搜索记录..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* 区块搜索功能 */}
          <div className="block-search-section">
            <div className="block-search-form">
              <div className="search-row">
                <div className="form-group">
                  <label>起始区块</label>
                  <input
                    type="number"
                    placeholder="默认: 9000000"
                    value={blockSearch.fromBlock}
                    onChange={(e) => setBlockSearch({...blockSearch, fromBlock: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label>结束区块</label>
                  <input
                    type="number"
                    placeholder="例如: 9001000"
                    value={blockSearch.toBlock}
                    onChange={(e) => setBlockSearch({...blockSearch, toBlock: e.target.value})}
                  />
                </div>
              </div>
              
              <div className="search-buttons">
                <button 
                  className="search-btn"
                  onClick={handleBlockSearch}
                  disabled={loading || !isConnected}
                >
                  {loading ? '搜索中...' : '🔍 搜索事件'}
                </button>
                <button 
                  className="clear-btn"
                  onClick={handleClearSearch}
                  disabled={loading}
                >
                  🗑️ 清空结果
                </button>
              </div>
              
              <div className="search-tips">
                <small>💡 提示: 
                  <br />• 区块号范围不要太大，避免查询超时
                  <br />• 将搜索指定区块范围内的所有 Instructor 事件
                </small>
              </div>
            </div>
          </div>

          <div className="records-list">
            {filteredRecords.length === 0 ? (
              <div className="empty-records">
                暂无数据记录
              </div>
            ) : (
              filteredRecords.map(record => (
                <div key={record.id} className="record-item">
                  <div className="record-header">
                    <span className={`record-type ${record.type}`}>
                      {record.type === 'transfer' ? '💸 转账' : '📝 日志'}
                    </span>
                    <span className="record-time">{record.timestamp}</span>
                  </div>
                  <div className="record-hash">
                    交易哈希: <code>{record.hash}</code>
                    {record.blockNumber && (
                      <span style={{ marginLeft: '10px', color: '#6c757d' }}>
                        区块: {record.blockNumber}
                      </span>
                    )}
                    {record.logIndex !== undefined && (
                      <span style={{ marginLeft: '10px', color: '#6c757d' }}>
                        日志索引: {record.logIndex}
                      </span>
                    )}
                  </div>
                  <div className="record-data">
                    {record.type === 'transfer' ? (
                      <div>
                        <p>金额: {record.data.amount} ETH</p>
                        <p>收款方: {formatAddress(record.data.recipient)}</p>
                        {record.data.message && (
                          <p>
                            留言: {record.data.message}
                            {record.data.messageIncluded === false && (
                              <span style={{ color: '#ffc107', marginLeft: '5px', fontSize: '12px' }}>
                                (未包含在交易中)
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <p>姓名: {record.data.name}</p>
                        <p>年龄: {record.data.age}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>

      {/* 自定义提示框 */}
      {notification.show && (
        <div className="notification-overlay">
          <div className={`notification-modal notification-${notification.type}`}>
            <div className="notification-header">
              <div className="notification-icon">
                {notification.type === 'success' && '✅'}
                {notification.type === 'error' && '❌'}
                {notification.type === 'warning' && '⚠️'}
                {notification.type === 'info' && 'ℹ️'}
              </div>
              <h3 className="notification-title">{notification.title}</h3>
              <button 
                className="notification-close"
                onClick={closeNotification}
              >
                ×
              </button>
            </div>
            <div className="notification-body">
              <p>{notification.message}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataChainSystem;
