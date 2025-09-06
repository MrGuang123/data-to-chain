import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("InfoContractModule", (m) => {
  const infoContract = m.contract("InfoContract");

  m.call(infoContract, "setInfo", ["John", 20n]);

  return { infoContract };
});
