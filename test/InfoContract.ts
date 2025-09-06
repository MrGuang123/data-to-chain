import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.connect();

describe("InfoContract", function () {
  it("Should set and get info correctly", async function () {
    const infoContract = await ethers.deployContract("InfoContract");

    await infoContract.setInfo("张三", 30n);
    
    const [name, age] = await infoContract.getInfo();
    expect(name).to.equal("张三");
    expect(age).to.equal(30n);
  });

  it("Should emit Instructor event when setting info", async function () {
    const infoContract = await ethers.deployContract("InfoContract");

    await expect(infoContract.setInfo("李四", 25n))
      .to.emit(infoContract, "Instructor")
      .withArgs("李四", 25n);
  });

  it("Should return correct greeting", async function () {
    const infoContract = await ethers.deployContract("InfoContract");
    
    expect(await infoContract.sayHi()).to.equal("Hello World!");
  });
});